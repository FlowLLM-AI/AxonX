from finance_mcp.core.files import atomic
from reme_app import register

from axonx.core.schedule import market
from axonx.core.tasks import OfflineTask

from ..schema import Plan


@register("a158_etl")
class A158ETLTask(OfflineTask):
    input_model = Plan
    stage = "etl"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        from ..data.dataset import TABLES, build
        from ..data.features import FEATURES

        snap = market(ctx.inputs["market_root"]).snapshot(TABLES, end=args.end)
        frame, quotes = build(snap, args.end)
        frame.write_parquet(run.artifacts / "features.parquet")
        quotes.write_parquet(run.artifacts / "quotes.parquet")
        atomic(run.artifacts / "columns.json", list(FEATURES))
        info.update(snapshot=snap.version, rows=len(frame))
        run.report(self.stage, feature_count=len(FEATURES), rows=len(frame))
