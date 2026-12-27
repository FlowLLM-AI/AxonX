from finance_mcp.core.files import atomic
from reme.app import register

from axonx.core.schedule.calendar import market
from axonx.core.tasks.offline import OfflineTask

from ...schema.plan import Plan


@register("a158_etl")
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
