import polars as pl
from reme.app import register

from axonx.core.tasks.offline import OfflineTask

from ...schema.plan import Plan


@register("a158_portfolio")
class Portfolio(OfflineTask):
    input_model = Plan
    stage = "portfolio"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        scores = pl.read_parquet(run.artifacts / "scores.parquet").filter("is_buyable_at_signal")
        ranks = pl.concat(
            [
                scores.with_columns(pool=pl.lit("all")),
                scores.filter(pl.col("index_weight_hs300") > 0).with_columns(pool=pl.lit("hs300")),
            ]
        ).sort(["pool", "trade_date", "pred", "ts_code"], descending=[False, False, True, False])
        ranks.write_parquet(run.artifacts / "ranks.parquet")
        run.report(self.stage, rows=len(ranks))
