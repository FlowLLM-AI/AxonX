from finance_mcp.utils.files import atomic

from ...components.schedule.calendar import market
from ...schema.a158 import Plan
from ..base import task
from ..offline import OfflineTask


@task("a158_etl")
class ETL(OfflineTask):
    input_model = Plan
    stage = "etl"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        from .dataset import TABLES, build
        from .features import FEATURES

        snap = market(ctx.paths, ctx.settings.market_root).snapshot(TABLES, end=args.end)
        frame, quotes = build(snap, args.end)
        frame.write_parquet(run.artifacts / "features.parquet")
        quotes.write_parquet(run.artifacts / "quotes.parquet")
        atomic(run.artifacts / "columns.json", list(FEATURES))
        info.update(snapshot=snap.version, rows=len(frame))
        run.report(self.stage, feature_count=len(FEATURES), rows=len(frame))
