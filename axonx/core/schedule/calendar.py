import os
from pathlib import Path

# The opening print is followed by two sessions of right-closed minutes.
TRADING_MINUTES = tuple(f"{m // 60:02}{m % 60:02}" for m in (*range(570, 691), *range(781, 901)))


def market_root(config, paths):
    if (root := os.environ.get("AXON_MARKET_ROOT")) is not None:
        if not root.strip():
            raise ValueError("AXON_MARKET_ROOT must point to a market directory")
        return Path(root).resolve()
    if workspace := os.environ.get("FINANCE_WORKSPACE"):
        return (Path(workspace) / paths.resource_dir / "tushare").resolve()
    if root := config.workspace.market_root:
        return (paths.workspace / root).resolve()
    return paths.workspace.parent / "finance" / paths.resource_dir / "tushare"


def market(root):
    from finance_mcp import Market

    return Market(root)


def minute_slots(slot: str) -> list[str]:
    return list(TRADING_MINUTES[: TRADING_MINUTES.index(slot) + 1])


def sessions(snap):
    import polars as pl

    calendar = snap.table("trade_cal")
    if "exchange" in calendar:
        calendar = calendar.filter(pl.col("exchange") == "SSE")
    days = calendar.filter(pl.col("is_open").cast(pl.Int8) == 1)["cal_date"].cast(pl.Int32).sort().to_list()
    if len(set(days)) != len(days):
        raise ValueError("Duplicate trading day")
    return days
