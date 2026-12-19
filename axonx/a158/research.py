"""A single frozen dataset supports the baseline and all four comparison runs."""

import os

from finance_mcp.utils.files import atomic, lock_directory, read

from axonx.research import market
from axonx.results import Publication

STAGES = ("etl", "train", "predict", "portfolio", "backtest")


def pipeline(ctx, args, folder, stages):
    import polars as pl

    from axonx.trading.simulation import simulate

    from . import etl, model
    from .analysis import FactorMetricsCalculator
    from .features import FEATURES
    from .reference import DEVIATIONS, QLIB_REFERENCE

    c = pl.col
    config = folder / "run.json"
    info = read(config, {})
    options = args.model_dump(mode="json")
    result = {}
    for stage in stages:
        ctx.check_cancelled()
        ctx.report(stage=stage)
        if stage == "etl":
            snap = market(ctx.paths).snapshot(etl.TABLES, end=args.end)
            frame, prices = etl.build(snap)
            data = folder / f"{snap.version}.parquet"
            if not data.exists():
                frame.write_parquet(data.with_suffix(".tmp"))
                data.with_suffix(".tmp").replace(data)
            path = folder / f"{snap.version}-prices.parquet"
            if not path.exists():
                prices.write_parquet(path.with_suffix(".tmp"))
                path.with_suffix(".tmp").replace(path)
            info = dict(options=options, version=snap.version, partitions=snap.partitions, stages=["etl"])
            atomic(config, info)
            result.update(rows=len(frame), columns=len(FEATURES))
            continue
        if info.get("options") != options:
            raise ValueError("Run ETL with this batch and plan first")
        version = info["version"]
        data = folder / f"{version}.parquet"
        if stage == "analysis":
            frame = pl.read_parquet(data).filter(c("is_buyable_at_signal") & c("label_valid"))
            summary, quantiles = FactorMetricsCalculator(10, 5).analyze_batch(frame, FEATURES)
            summary.write_parquet(folder / "analysis.parquet")
            quantiles.write_parquet(folder / "quantiles.parquet")
            result["features"] = len(FEATURES)
            continue
        order = STAGES
        index = order.index(stage)
        if info["stages"][:index] != list(order[:index]):
            raise ValueError(f"Missing prerequisite for {stage}")
        info["stages"] = list(order[:index])
        atomic(config, info)
        if stage == "train":
            result.update(model.prepare(folder, pl.read_parquet(data), args))
        elif stage == "predict":
            fitted = model.lgb.Booster(model_file=str(folder / "model.txt"))
            scores = model.predict(pl.read_parquet(data), fitted, args.cutoff)
            scores.write_parquet(folder / "scores.parquet")
        elif stage == "portfolio":
            scores = pl.read_parquet(folder / "scores.parquet").filter("is_buyable_at_signal")
            ranks = pl.concat(
                [
                    scores.with_columns(pl.lit("all").alias("pool")),
                    scores.filter(c("index_weight_hs300") > 0).with_columns(pl.lit("hs300").alias("pool")),
                ]
            )
            ranks.sort(
                ["pool", "trade_date", "pred", "ts_code"], descending=[False, False, True, False]
            ).group_by("pool", "trade_date", maintain_order=True).head(max(args.tops)).write_parquet(
                folder / "rankings.parquet"
            )
        elif stage == "backtest":
            frame = pl.read_parquet(folder / f"{version}-prices.parquet").filter(
                c("trade_date") >= args.cutoff
            )
            prices = {d: p for (d,), p in frame.partition_by("trade_date", as_dict=True).items()}
            pub = Publication(ctx.paths.workspace, "a158", "backtest", args.batch, "1500", max(prices))
            rankings = pl.read_parquet(folder / "rankings.parquet")
            pools = sorted(set(rankings["pool"]))
            if not pools:
                raise ValueError("No eligible targets")
            for pool in pools:
                rows = rankings.filter(c("pool") == pool)
                signals = {
                    d: r.to_dicts() for (d,), r in rows.partition_by("trade_date", as_dict=True).items()
                }
                for n in args.tops:
                    ctx.check_cancelled()
                    result[f"{pool}-{n}"] = simulate(
                        pub.portfolio(pool, None, n),
                        "1500",
                        prices,
                        signals,
                        n,
                        holding_days=args.holding_days,
                    )
            atomic(pub.path / "assumptions.json", dict(reference=QLIB_REFERENCE, deviations=DEVIATIONS))
            result["published"] = pub.publish(
                pools=pools, emas=[None], tops=args.tops, snapshot=version, options=options
            )
        info["stages"].append(stage)
        atomic(config, info)
    return result


def compare(ctx, args, root):
    info = read(root / "run.json")
    if not info or any(info["options"][k] != getattr(args, k) for k in ("start", "end")):
        raise ValueError("Run ETL with matching dates first")
    results = {}
    for label in ("rank", "csz"):
        for preset in ("axonx", "qlib"):
            batch = f"{args.batch}-{label}-{preset}"
            plan = args.model_copy(update=dict(batch=batch, preset=preset, label=label))
            target = root.parent.parent / batch / args.slot
            with lock_directory(target):
                for suffix in (".parquet", "-prices.parquet"):
                    source = root / (info["version"] + suffix)
                    if not (target / source.name).exists():
                        os.link(source, target / source.name)
                atomic(target / "run.json", dict(info, options=plan.model_dump(), stages=["etl"]))
                results[batch] = pipeline(ctx, plan, target, STAGES[1:])
    atomic(root / "comparison.json", results)
    return results
