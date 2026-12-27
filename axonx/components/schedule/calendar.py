import os
from pathlib import Path


def market(paths, market_root=None):
    from finance_mcp import Market

    if "AXON_MARKET_ROOT" in os.environ:
        return Market(Path(os.environ["AXON_MARKET_ROOT"]))
    if market_root and not os.environ.get("FINANCE_WORKSPACE"):
        return Market((paths.workspace / market_root).resolve())
    workspace = Path(os.environ.get("FINANCE_WORKSPACE") or paths.workspace.parent / "finance")
    return Market(workspace / paths.resource_dir / "tushare")


def minute_slots(slot):
    minutes = [*range(570, 691), *range(781, 901)]
    times = [f"{m // 60:02}{m % 60:02}" for m in minutes]
    return times[: times.index(slot) + 1]


def sessions(snap):
    import polars as pl

    calendar = snap.table("trade_cal")
    if "exchange" in calendar:
        calendar = calendar.filter(pl.col("exchange") == "SSE")
    days = calendar.filter(pl.col("is_open").cast(pl.Int8) == 1)["cal_date"].cast(pl.Int32).sort().to_list()
    if len(set(days)) != len(days):
        raise ValueError("Duplicate trading day")
    return days
