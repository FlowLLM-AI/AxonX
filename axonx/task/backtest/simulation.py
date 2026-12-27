"""Small close-price example. Keep the full trading engine in the downstream application."""

import polars as pl
from finance_mcp.utils.files import atomic


def simulate(path, prices, rankings, n):
    cash, holdings = 1.0, {}
    daily, orders, positions = [], [], []
    path.mkdir(parents=True, exist_ok=True)
    for i, (day, quotes) in enumerate(sorted(prices.items())):
        market = {r["ts_code"]: r for r in quotes.iter_rows(named=True)}
        for code, lot in list(holdings.items()):
            quote = market.get(code)
            if not quote or quote["market_status"] != "quoted":
                continue
            lot["price"] = quote["price"]
            lot["shares"] *= quote["adjustment_factor"] / lot["factor"]
            lot["factor"] = quote["adjustment_factor"]
            if i >= lot["exit"] and quote["can_sell"]:
                value = lot["shares"] * lot["price"]
                cash += value * (1 - 0.0015)
                orders.append((day, code, "sell", value, value * 0.0015))
                del holdings[code]
        value = cash + sum(p["shares"] * p["price"] for p in holdings.values())
        for row in rankings.get(day, [])[:n]:
            code = row["ts_code"]
            q = market[code]
            if code in holdings or not q["can_buy"] or cash < 1e-10:
                continue
            cost = min(cash, value / (n))
            amount = cost / 1.0005
            holdings[code] = {
                "shares": amount / q["price"],
                "price": q["price"],
                "factor": q["adjustment_factor"],
                "exit": i + 1,
            }
            cash -= cost
            orders.append((day, code, "buy", amount, cost - amount))
        nav = cash
        for code, lot in holdings.items():
            value = lot["shares"] * lot["price"]
            positions.append((day, code, lot["shares"], lot["price"], value))
            nav += value
        daily.append({"trade_date": day, "net_value": nav, "cash": cash, "count": len(holdings)})
    atomic(path / "daily.json", daily)
    pl.DataFrame(
        orders, schema=["trade_date", "ts_code", "side", "amount", "fee"], orient="row"
    ).write_parquet(path / "orders.parquet")
    pl.DataFrame(
        positions, schema=["trade_date", "ts_code", "shares", "price", "value"], orient="row"
    ).write_parquet(path / "positions.parquet")
    return daily[-1]["net_value"]
