import asyncio
import math
from datetime import date, timedelta
from types import SimpleNamespace

import polars as pl
from finance_mcp.tushare import Market
from flowllm.core import Paths

from axonx import Application
from axonx.tasks import Analysis, Compare, Plan, Research


def market(tmp_path):
    days, current = [], date(2024, 1, 1)
    while len(days) < 110:
        if current.weekday() < 5:
            days.append(current.strftime("%Y%m%d"))
        current += timedelta(days=1)
    root = tmp_path / "tushare"
    root.mkdir()
    codes = [f"{600000 + i:06d}.SH" for i in range(24)]
    pl.DataFrame({"cal_date": days, "is_open": [1] * len(days)}).write_parquet(root / "trade_cal.parquet")
    pl.DataFrame(
        {"ts_code": codes, "name": codes, "list_date": ["20100101"] * 24, "delist_date": [None] * 24},
        schema_overrides={"delist_date": pl.String},
    ).write_parquet(root / "stock_basic.parquet")
    pl.DataFrame(
        schema={key: pl.String for key in ("ts_code", "name", "start_date", "ann_date")}
    ).write_parquet(root / "namechange.parquet")
    prices = [10.0 + i for i in range(24)]
    for t, day in enumerate(days):
        partition = root / day[:4] / day
        partition.mkdir(parents=True)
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
        pl.DataFrame(rows).write_parquet(partition / "daily.parquet")
        pl.DataFrame({"ts_code": codes, "trade_date": [day] * 24, "adj_factor": [1.0] * 24}).write_parquet(
            partition / "adj_factor.parquet"
        )
    pl.DataFrame(
        {
            "index_code": ["000300.SH"] * 24,
            "trade_date": [days[0]] * 24,
            "con_code": codes,
            "weight": [100 / 24] * 24,
        }
    ).write_parquet(root / days[0][:4] / days[0] / "index_weight.parquet")
    return days


def test_research(tmp_path, monkeypatch):
    monkeypatch.delenv("FINANCE_WORKSPACE", raising=False)
    days = market(tmp_path)
    store = Market(tmp_path / "finance/resource/tushare")
    for path in (tmp_path / "tushare").rglob("*.parquet"):
        table = pl.read_parquet(path)
        if path.stem == "namechange":
            table = pl.DataFrame(
                dict(ts_code=["600000.SH"], name=["TEST"], ann_date=["20090101"], start_date=["20090101"])
            )
        day = path.parent.name if path.parent.name.isdigit() else "static"
        store.publish(path.stem, day, table.to_pandas())
        if path.stem == "daily":
            store.publish(
                "stk_limit",
                day,
                table.select(
                    "ts_code",
                    "trade_date",
                    (pl.col("pre_close") * 1.1).alias("up_limit"),
                    (pl.col("pre_close") * 0.9).alias("down_limit"),
                ).to_pandas(),
            )
    ctx = SimpleNamespace(
        paths=Paths.resolve("axonx", tmp_path / "axonx"),
        report=lambda **kw: None,
        check_cancelled=lambda: None,
    )
    original = Plan(cutoff=days[85], rounds=4, tops=[5])
    result = asyncio.run(Research().run(ctx, original))
    assert asyncio.run(Analysis().run(ctx, original))["features"] == 158
    assert result["columns"] == 158 and result["iterations"] > 0
    plan = Plan(cutoff=days[85], rounds=4, tops=[5], refresh=True, end=days[-1])
    assert asyncio.run(Research().run(ctx, plan))["reused"]

    async def query():
        async with Application(workspace_dir=str(ctx.paths.workspace)) as app:
            assert len(app.registry.backends("task")) == 8
            entry = (await app.call("result_catalog")).answer[0]
            response = await app.call("backtest_result", version=entry["version"], pool="all", top=5)
            assert response.success, response
            assert len(response.answer["daily"]) == 25

    asyncio.run(query())
    assert len(asyncio.run(Compare().run(ctx, original.model_copy(update={"end": days[-1]})))) == 4
