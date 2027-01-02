import asyncio
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from uuid import uuid4

import polars as pl
import pytest
from finance_mcp import Market
from reme_app.task.catalog import TaskCatalog
from reme_app.task.runner import run_task

from axonx import AxonXApp
from axonx.core.result.storage import locate, record, reference
from axonx.plugins.a158.schema import DatasetRequest, TrainRequest


def runner(root, plugin):
    plan = AxonXApp.plan({"plugins": [plugin], "workspace": {"root": str(root)}})
    catalog = TaskCatalog(plan.registry)

    def task(stage, **kwargs):
        spec = catalog.prepare(plan, plugin + "_" + stage, kwargs, direct=True, task_id=uuid4().hex)
        output = run_task(catalog, spec, lambda *_: None, lambda: None)
        assert output["status"] == "succeeded"
        return locate(root, output)

    return task


def children(root, parent):
    return {
        p.parent.parent.name.split("_", 1)[1]: p.parent
        for p in (root / "tasks").glob("*/*/run.json")
        if record(p).get("parent_task_id") == parent.name
    }


def market(tmp_path):
    days, current = [], date(2024, 1, 1)
    while len(days) < 110:
        if current.weekday() < 5:
            days.append(current.strftime("%Y%m%d"))
        current += timedelta(days=1)
    store = Market(tmp_path / "finance/resource/tushare")

    def publish(name, data, day="static"):
        store.publish(name, day, pl.DataFrame(data).to_pandas())

    codes = [f"{600000 + i:06d}.SH" for i in range(24)]
    publish("trade_cal", {"cal_date": days, "is_open": [1] * len(days)})
    publish(
        "stock_basic",
        {"ts_code": codes, "name": codes, "list_date": ["20100101"] * 24, "delist_date": [None] * 24},
    )
    publish(
        "namechange",
        {"ts_code": [codes[0]], "name": ["TEST"], "ann_date": ["20090101"], "start_date": ["20090101"]},
    )
    prices = [10.0 + i for i in range(24)]
    for t, day in enumerate(days):
        rows = []
        for i, code in enumerate(codes):
            previous = prices[i]
            close = previous * (1 + 0.004 * math.sin(t * 0.43 + i * 0.67) + 0.0002)
            volume = 100000.0 + 3000 * math.cos(t * 0.21 + i)
            rows.append(
                {
                    "ts_code": code,
                    "trade_date": day,
                    "open": previous,
                    "high": max(previous, close) * 1.005,
                    "low": min(previous, close) * 0.995,
                    "close": close,
                    "pre_close": previous,
                    "vol": volume,
                    "amount": volume * close / 10,
                }
            )
            prices[i] = close
        publish("daily", rows, day)
        publish("adj_factor", {"ts_code": codes, "trade_date": [day] * 24, "adj_factor": [1.0] * 24}, day)
        limits = [
            {
                "ts_code": row["ts_code"],
                "trade_date": day,
                "up_limit": row["pre_close"] * 1.1,
                "down_limit": row["pre_close"] * 0.9,
            }
            for row in rows
        ]
        publish("stk_limit", limits, day)
    publish(
        "index_weight",
        {
            "index_code": ["000300.SH"] * 24,
            "trade_date": [days[0]] * 24,
            "con_code": codes,
            "weight": [100 / 24] * 24,
        },
        days[0],
    )
    return days


def test_research(tmp_path, monkeypatch):
    from axonx.core.result import LocalResults

    days = market(tmp_path)
    monkeypatch.setenv("FINANCE_WORKSPACE", str(tmp_path / "finance"))
    monkeypatch.delenv("AXON_MARKET_ROOT", raising=False)
    root = tmp_path / "research"
    run = runner(root, "a158")
    recipe = {
        "backtest": {"args": {"tops": [5, 10]}},
        "train": {"args": {"rounds": 4, "cutoff": days[85]}},
        "etl": {"args": {"end": days[-1]}},
    }
    tasks = children(root, run("research", tasks=recipe))
    assert set(tasks) == {"etl", "train", "predict", "evaluate", "selection", "backtest"}
    assert pl.read_parquet(tasks["predict"] / "data/scores.parquet").height == 600
    assert pl.read_parquet(tasks["selection"] / "data/ranks.parquet").height == 1200
    assert len(record(tasks["etl"] / "metadata.json")["features"]) == 158
    assert "tops" not in record(tasks["train"] / "args.json")
    assert record(tasks["backtest"] / "run.json")["upstream"].keys() == {"selection", "dataset"}
    assert len(record(tasks["train"] / "metadata.json")["models"]) == 1
    before = LocalResults(root).catalog()
    assert len(before) == 1 and len(before[0]["choices"]) == 4
    for task in tasks.values():
        (task / "report.json").unlink(missing_ok=True)
    again = children(root, run("research", tasks=recipe))
    assert all(
        record(folder / "run.json")["reused_from"] == reference(tasks[k]) for k, folder in again.items()
    )
    assert LocalResults(root).catalog() == before
    request = {"upstream": {"dataset": reference(again["etl"])}, "rounds": 4, "cutoff": days[85]}

    def submit(_):
        return record(run("train", **request) / "run.json")

    with ThreadPoolExecutor(2) as pool:
        copies = list(pool.map(submit, range(2)))
    assert all(r["reused_from"] == reference(tasks["train"]) for r in copies)
    forced = run("train", force=True, **request)
    assert "reused_from" not in record(forced / "run.json")
    for path in (forced, tasks["train"]):
        (path / "data/model.txt").write_text("corrupt")
    fresh = run("train", **request)
    assert "reused_from" not in record(fresh / "run.json")
    alias = again["etl"] / "args.json"
    original = alias.read_bytes()
    alias.write_text("{}")
    with pytest.raises(ValueError, match="Mismatched reuse source"):
        run("train", **request)
    alias.write_bytes(original)

    async def query():
        async with AxonXApp(plugins=["studio"], workspace={"root": str(root)}) as app:

            async def call(job, **kwargs):
                result = await app.call(job, **kwargs)
                assert result.success, result
                return result.answer

            data = await call("list_task_runs", task_name="a158_etl")
            assert len(data) == 2 and all("fields" not in r and "files" not in r for r in data)
            data = await call(
                "list_task_runs", **reference(again["etl"]), field_offset=50, include_reports=True
            )
            assert data[0]["fields"][0]["index"] == 51
            assert len(data[0]["fields"]) == 50 and "report" not in data[0]
            models = await call("list_task_runs", **reference(fresh), include_reports=True)
            assert len(models[0]["models"]) == 1 and "path" not in str(models[0]["models"])
            page = await call("list_accounts", filters={"pool": "all"}, limit=1)
            assert page["total"] == 2
            row = page["items"][0]
            detail = await call(
                "get_studio_data",
                view="backtest",
                **reference(tasks["backtest"]),
                choice_id=row["choice"]["choice_id"],
                period=3,
            )
            assert len(detail["daily"]) == 3 and detail["day"] == days[-1]

    asyncio.run(query())


@pytest.mark.parametrize(
    "patch",
    [
        {"args": {"upstream": {}}},
        {"args": {"force": True}},
        {"task_name": "a158_etl"},
        {"task_name": "other"},
    ],
)
def test_research_validates_before_submission(tmp_path, patch):
    task = runner(tmp_path, "a158")
    with pytest.raises(ValueError):
        task("research", tasks={"train": patch})
    assert not (tmp_path / "tasks/a158_etl").exists()


@pytest.mark.parametrize("date", ["20240231", 20241301, "2024"])
def test_dates(date):
    assert DatasetRequest(end=20240101).end == "20240101"
    with pytest.raises(ValueError):
        TrainRequest(cutoff=date)


@pytest.mark.parametrize(
    "scores,expected",
    [
        ([1.0, 2.0, 3.0], 1.0),
        ([3.0, 2.0, 1.0], -1.0),
        ([1.0, 1.0, 1.0], None),
        ([1.0, 1.0, 2.0], 0.8660254037844387),
    ],
)
def test_evaluation_keeps_missing_winners(scores, expected):
    from axonx.plugins.a158.schema import EvaluationRequest
    from axonx.plugins.a158.strategy.evaluation import evaluate, report

    keys = ["trade_date", "ts_code"]
    frame = pl.DataFrame({"trade_date": ["20240401"] * 3, "ts_code": list("ABC"), "pred": scores})
    labels = frame.select(keys).with_columns(
        label_valid=pl.lit(True), label_return=pl.Series([0.01, 0.02, 0.03])
    )

    def measure(y):
        return evaluate(frame, y, keys, EvaluationRequest(tops=[1], groups=2), lambda: None)

    value = measure(labels)["pred_ic"].item()
    assert value == pytest.approx(expected) if expected is not None else value is None
    late = measure(labels.with_columns(label_valid=pl.lit(False)))
    assert late["pred_top1_valid"].item() == 0 and late["pred_top1"].item() is None
    assert report(late).tables[1].rows[0]["sharpe"] is None
    assert report(late).tables[2].rows[0]["valid"] == 0
