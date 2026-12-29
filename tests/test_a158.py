import asyncio
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from threading import Barrier
from types import SimpleNamespace

import polars as pl
import pytest
from finance_mcp import Market
from finance_mcp.core.files import atomic
from reme_app import register

from axonx import Application
from axonx.core.result import reference
from axonx.core.result.storage import task_dir
from axonx.core.tasks import OFFLINE, OfflineTask, research_chain
from axonx.plugins.a158.schema import Plan
from axonx.plugins.a158.tasks.etl.dataset import TABLES, build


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
    monkeypatch.delenv("FINANCE_WORKSPACE", raising=False)
    monkeypatch.delenv("AXON_MARKET_ROOT", raising=False)
    days = market(tmp_path)
    workspace = tmp_path / "axonx"

    def execute(name="a158_research", root=workspace, cutoff=days[85], *, expect_failure=False):
        command = [
            sys.executable,
            "-I",
            "-m",
            "axonx",
            "task",
            f"workspace.root={root}",
            name,
            f"cutoff={cutoff}",
            f"end={days[-1]}",
            "rounds=4",
            "tops=[5]",
        ]
        completed = subprocess.run(
            command, check=False, cwd=tmp_path, text=True, capture_output=True, timeout=120
        )
        if expect_failure:
            assert completed.returncode != 0, completed.stdout
            return None
        assert completed.returncode == 0, completed.stderr
        return json.loads(completed.stdout)

    snap = Market(tmp_path / "finance/resource/tushare").snapshot(TABLES)
    snap.partitions["daily"].pop(days[-1])
    with pytest.raises(ValueError, match="Missing open session"):
        build(snap, days[-1])

    execute(cutoff="invalid", expect_failure=True)
    assert not (workspace / "tasks").exists()

    parent = execute()
    rows = parent["result"]
    assert {row["parent_task_id"] for row in rows} == {parent["task_id"]}
    assert [r["task_name"] for r in rows] == ["a158_" + name for name in OFFLINE]
    assert len({r["task_id"] for r in rows}) == 5
    assert not (workspace / "daemon").exists()
    result = rows[-1]
    assert "reports" not in result
    assert result["status"] == "succeeded"

    async def query():
        async with Application(workspace={"root": str(workspace)}) as app:
            assert set(app.registry.backends("task")) == {"a158_" + name for name in (*OFFLINE, "research")}
            (entry,) = (await app.call("list_studio_options")).answer
            assert entry["version"] == result["version"]
            assert all("ema" not in option for option in entry["choices"])
            token = entry["choices"][0]["id"]
            response = await app.call(
                "get_studio_data", view="backtest", version=entry["version"], choice_id=token
            )
            assert response.success, response
            assert len(response.answer["daily"]) == 25
            (report,) = (
                await app.call("list_task_runs", include_reports=True, task_id=result["task_id"])
            ).answer
            assert report["trigger"] == "manual"
            assert report["stage"] == "backtest"
            assert report["parent_task_id"] == parent["task_id"]
            (etl,) = (await app.call("list_task_runs", include_reports=True, task_name="a158_etl")).answer
            assert etl["reports"][-1]["summary"]["feature_count"] == 158
            assert len((await app.call("list_task_runs", trigger="manual")).answer) == 5
            assert not (
                await app.call(
                    "get_studio_data", view="backtest", version=entry["version"], choice_id="1" * 32
                )
            ).success

    asyncio.run(query())
    reused = execute()["result"]
    assert [r["reused_from"] for r in reused] == [r["task_id"] for r in rows]
    assert reused[-1]["version"] == rows[-1]["version"]
    assert not (workspace / "tasks/.index").exists()

    assert execute("a158_backtest")["result"]["reused_from"] == rows[-1]["task_id"]

    # ETL succeeds, but a one-day training window cannot produce valid labels.
    rejected = tmp_path / "rejected"
    execute(root=rejected, cutoff=days[1], expect_failure=True)
    states = {
        file.parent.parent.name: json.loads(file.read_text())["status"]
        for file in rejected.glob("tasks/*/*/metadata.json")
    }
    assert states == {"a158_etl": "succeeded", "a158_train": "failed"}
    assert not list(rejected.glob("tasks/*/*/commit.json"))


def test_research_rejects_ambiguous_producers(tmp_path):
    plan = SimpleNamespace(family="a158", batch="trial", slot="1500")
    row = {"strategy": "a158", "batch": plan.batch, "slot": plan.slot, "status": "succeeded", "stage": "etl"}
    first, second = [task_dir(tmp_path, "a158_etl", key) for key in ("first", "second")]
    for folder in (first, second):
        atomic(folder / "metadata.json", {**row, **reference(folder)})
    with pytest.raises(ValueError, match="Conflicting"):
        research_chain(tmp_path, plan)
    atomic(second / "metadata.json", {**row, **reference(second), "reused_from": first.name})
    assert research_chain(tmp_path, plan) == {"etl": first}
    atomic(first / "source.json", {"task_name": "train", "task_id": "missing"})
    with pytest.raises(ValueError, match="Broken"):
        research_chain(tmp_path, plan)


def test_numeric_dates_and_invalid_days():
    for name in ("start", "cutoff", "end"):
        options = Plan.model_json_schema()["properties"][name]["anyOf"]
        assert {o["type"] for o in options} == {"string", "integer"}
    assert Plan(cutoff=20240229, end=20240301).cutoff == "20240229"
    for day in [True, 20240230, 2024011, 202301011, 20240229.0]:
        with pytest.raises(ValueError):
            Plan(cutoff=day, end=20240301)


def test_manual_and_scheduled_runs_share_one_producer(tmp_path):
    @register("sample_etl")
    class Sample(OfflineTask):
        stage = "etl"
        input_model = Plan

        def execute_stage(self, ctx, args, run, info):
            (run.artifacts / "payload").write_text(ctx.task_id)

    concurrent = Barrier(2)

    def execute(schedule):
        ctx = SimpleNamespace(
            paths=SimpleNamespace(workspace=tmp_path),
            task_name="sample_etl",
            task_id="timed" if schedule else "direct",
            task_dir=tmp_path / "tasks" / "sample_etl" / ("timed" if schedule else "direct"),
            schedule_name=schedule,
            parent_task_id=None,
            request=Plan(cutoff=20230101, end=20241231),
            check_cancelled=lambda: None,
            report=lambda **kw: None,
        )
        concurrent.wait(timeout=10)
        return Sample().execute(ctx)

    with ThreadPoolExecutor(max_workers=2) as pool:
        rows = list(pool.map(execute, [None, "app.daily"]))
    assert {r["trigger"] for r in rows} == {"manual", "scheduled"}
    (producer,) = [r for r in rows if "reused_from" not in r]
    (reuse,) = [r for r in rows if "reused_from" in r]
    assert reuse["reused_from"] == producer["task_id"]
    (payload,) = tmp_path.glob("tasks/sample_etl/*/artifacts/payload")
    assert payload.read_text() == producer["task_id"]
