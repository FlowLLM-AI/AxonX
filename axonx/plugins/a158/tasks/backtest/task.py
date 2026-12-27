import polars as pl
from reme.app import register

from axonx.core.result import Publication
from axonx.core.tasks.offline import OfflineTask

from ...schema.plan import Plan
from .simulation import simulate


@register("a158_backtest")
class Backtest(OfflineTask):
    input_model = Plan
    stage = "backtest"
    views = ("backtest",)

    def execute_stage(self, ctx, args, run, info):
        quotes = pl.read_parquet(run.artifacts / "quotes.parquet")
        ranks = pl.read_parquet(run.artifacts / "ranks.parquet")
        prices = {
            d: p
            for (d,), p in quotes.filter(pl.col("trade_date") >= args.cutoff)
            .partition_by("trade_date", as_dict=True)
            .items()
        }
        pub = Publication(
            run.directory, args.family, "backtest", args.batch, args.slot, max(prices), strategy_label="A158"
        )
        for (pool,), rows in ranks.partition_by("pool", as_dict=True).items():
            signals = {
                d: part.head(max(args.tops)).to_dicts()
                for (d,), part in rows.partition_by("trade_date", as_dict=True).items()
            }
            for top in args.tops:
                ctx.check_cancelled()
                simulate(pub.portfolio(pool, None, top), prices, signals, top)
        run.report(self.stage, rows=len(prices))
        return pub.prepare(snapshot=info["snapshot"])
