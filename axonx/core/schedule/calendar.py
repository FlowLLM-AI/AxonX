import os
from pathlib import Path


def market_root(config, paths):
    if "AXON_MARKET_ROOT" in os.environ:
        return Path(os.environ["AXON_MARKET_ROOT"]).resolve()
    if workspace := os.environ.get("FINANCE_WORKSPACE"):
        return (Path(workspace) / paths.resource_dir / "tushare").resolve()
    if root := config.workspace.market_root:
        return (paths.workspace / root).resolve()
    return paths.workspace.parent / "finance" / paths.resource_dir / "tushare"


def market(root):
    from finance_mcp import Market

    return Market(root)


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
