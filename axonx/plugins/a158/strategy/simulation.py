"""Small close-price example. Keep the full trading engine in the downstream application."""

import polars as pl


def simulate(prices, rankings, n, args):
    cash, holdings = 1.0, {}
    daily, orders, positions = [], [], []
    for i, (day, quotes) in enumerate(sorted(prices.items())):
        start = len(orders)
        previous = daily[-1]["net_value"] if daily else 1.0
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
                cash += value * (1 - args.sell_cost_rate)
                orders.append((day, code, "sell", value, value * args.sell_cost_rate))
                del holdings[code]
        value = cash + sum(p["shares"] * p["price"] for p in holdings.values())
        for row in rankings.get(day, [])[:n]:
            code = row["ts_code"]
            q = market[code]
            if code in holdings or not q["can_buy"] or cash < 1e-10:
                continue
            cost = min(cash, value / n)
            amount = cost / (1 + args.buy_cost_rate)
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
        daily.append(
            {
                "trade_date": day,
                "net_value": nav,
                "cash": cash,
                "count": len(holdings),
                "net_return": nav / previous - 1,
                "transaction_cost": sum(r[4] for r in orders[start:]) / previous,
                "turnover": sum(r[3] for r in orders[start:]) / previous,
            }
        )
    return daily, {
        "orders": pl.DataFrame(
            orders,
            schema={
                "trade_date": pl.String,
                "ts_code": pl.String,
                "side": pl.String,
                "amount": pl.Float64,
                "fee": pl.Float64,
            },
            orient="row",
        ),
        "positions": pl.DataFrame(
            positions,
            schema={
                "trade_date": pl.String,
                "ts_code": pl.String,
                "shares": pl.Float64,
                "price": pl.Float64,
                "value": pl.Float64,
            },
            orient="row",
        ),
    }
