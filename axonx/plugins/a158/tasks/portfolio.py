from reme_app import register

from axonx.core.tasks import OfflineTask

from ..schema import Plan


@register("a158_portfolio")
class A158PortfolioTask(OfflineTask):
    input_model = Plan
    stage = "portfolio"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        import polars as pl

        from ..strategy.portfolio import rank

        ranks = rank(pl.read_parquet(run.artifacts / "scores.parquet"))
        ranks.write_parquet(run.artifacts / "ranks.parquet")
        run.report(self.stage, rows=len(ranks))
