"""Evaluate raw signals on a fixed set of predictions. Never fill a missing winner."""

from statistics import mean, stdev

import polars as pl


def ratio(values):
    vals = [x for x in values if x is not None]
    if len(vals) < 2 or not (sd := stdev(vals)):
        return None
    return mean(vals) / sd


def evaluate(scores, labels, keys, args, check):
    c = pl.col
    if scores.select(keys).is_duplicated().any() or labels.select(keys).is_duplicated().any():
        raise ValueError("Duplicate label or signal keys")
    frame = scores.join(
        labels.select(*keys, "label_valid", "label_return"), on=keys, how="left", validate="1:1"
    )
    frame = frame.with_columns(
        pl.when(c("label_valid") & c("label_return").is_finite()).then(c("label_return")).alias("y")
    )
    signals = ["pred"]
    rows = []
    for day in frame.partition_by(keys[:-1], as_dict=True).values():
        check()
        base = day["y"].mean()
        median = day["y"].median()
        row = {k: day[k][0] for k in keys[:-1]}
        row.update(total=len(day), valid=day["y"].count(), mean=base, median=median)
        for signal in signals:
            valid = day.drop_nulls("y")
            ic = None
            if len(valid) > 1 and valid[signal].n_unique() > 1 and valid["y"].n_unique() > 1:
                ic = valid.select(pl.corr(c(signal).rank(), c("y").rank())).item()
            row[signal + "_ic"] = ic
            sorted_day = day.sort([signal, "ts_code"], descending=[True, False])
            for n in args.tops:
                winners = sorted_day["y"].head(n)
                prefix = f"{signal}_top{n}"
                row.update(
                    {
                        prefix: winners.mean(),
                        prefix + "_size": len(winners),
                        prefix + "_valid": winners.count(),
                    }
                )
            for i in range(args.groups):
                lo = i * len(day) // args.groups
                hi = (i + 1) * len(day) // args.groups
                group = sorted_day["y"][lo:hi]
                row[f"{signal}_group{i + 1}"] = group.mean()
                row[f"{signal}_group{i + 1}_valid"] = group.count()
        rows.append(row)
    if not rows:
        raise ValueError("Empty formal prediction")
    return pl.DataFrame(rows, infer_schema_length=None)


def report(daily):
    from axonx.core.schema import TaskReport
    from axonx.core.schema.report import Table

    stats = []
    top = []
    groups = []
    for column in daily.columns:
        if column.endswith("_ic"):
            values = daily[column]
            stats.append(
                {
                    "signal": column[:-3],
                    "valid_days": values.count(),
                    "rank_ic": values.mean(),
                    "icir": ratio(values),
                }
            )
        elif "_top" in column and column.rsplit("_top", 1)[1].isdigit():
            signal, n = column.rsplit("_top", 1)
            values = daily[column].cast(pl.Float64)
            row = {
                "signal": signal,
                "top": int(n),
                "selected": daily[column + "_size"].sum(),
                "valid": daily[column + "_valid"].sum(),
                "days": values.count(),
                "mean_return": values.mean(),
                "sharpe": ratio(values),
            }
            for name in ("mean", "median"):
                diff = values - daily[name].cast(pl.Float64)
                row["excess_" + name] = diff.mean()
                row["ir_" + name] = ratio(diff)
            top.append(row)
        elif column.startswith("pred_group") and column[10:].isdigit():
            groups.append(
                {
                    "group": int(column[10:]),
                    "mean_return": daily[column].mean(),
                    "valid": daily[column + "_valid"].sum(),
                }
            )
    tables = [Table.preview("signals", "Rank IC", stats), Table.preview("top", "Top N · Sharpe (rf=0)", top)]
    if groups:
        tables.append(Table.preview("groups", "Score groups", groups))
    trend = daily.sort("trade_date")
    step = max(1, (len(trend) + 1999) // 2000)
    return TaskReport(
        tables=tables,
        charts=[
            {
                "key": "trend",
                "label": f"Rank IC · every {step} session(s)",
                "type": "line",
                "x": trend["trade_date"].cast(pl.Int64).to_list()[::step],
                "y": trend["pred_ic"].to_list()[::step],
            }
        ],
    )
