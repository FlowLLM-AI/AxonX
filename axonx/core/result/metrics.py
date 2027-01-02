"""One set of interval metrics for simulated accounts."""

from math import sqrt
from statistics import mean, stdev


def ratio(values):
    if len(values) < 2 or not (sigma := stdev(values)):
        return None
    return sqrt(252) * mean(values) / sigma


def metrics(days, base=1.0, benchmarks=None, trades=None, calendar=None):
    if not days or base <= 0:
        raise ValueError("Expected a funded account")
    level = peak = base
    drawdown = 0.0
    returns = []
    for row in days:
        value = row["net_value"]
        peak = max(peak, value)
        drawdown = min(drawdown, value / peak - 1)
        returns.append(value / level - 1)
        level = value
    n = len(days)
    stats = {
        "gain": level / base - 1,
        "growth": (level / base) ** (252 / n) - 1,
        "drawdown": drawdown,
        "win_rate": sum(v > 0 for v in returns) / n,
        "sharpe": ratio(returns),
        "days": n,
    }
    for key in ("turnover", "transaction_cost"):
        stats[key] = mean(d[key] for d in days) if all(d.get(key) is not None for d in days) else None
    for name, values in (benchmarks or {}).items():
        paired = [
            a - b
            for day, a in zip(days, returns, strict=True)
            if (b := values.get(day["trade_date"])) is not None
        ]
        stats["coverage_" + name] = len(paired)
        stats["ir_" + name] = ratio(paired) if len(paired) == n else None
    if trades:
        stats["trade_win_rate"] = mean(
            float(t["realized_return"] * t["principal"] > t["fee"]) for t in trades
        )
        index = {day: i for i, day in enumerate(calendar or [])}
        if all(t["entry_date"] in index and t["exit_date"] in index for t in trades):
            stats["holding_days"] = mean(index[t["exit_date"]] - index[t["entry_date"]] for t in trades)
    return stats
