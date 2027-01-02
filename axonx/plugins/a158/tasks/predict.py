from finance_mcp.core.files import read
from reme_app import register

from axonx.core.schema import ModelManifest
from axonx.core.schema.report import Table, TaskReport
from axonx.core.tasks import PREDICT, OfflineTask


@register("a158_predict")
class A158PredictTask(OfflineTask):
    contract = PREDICT
    dependencies = ("lightgbm",)

    def execute_stage(self, ctx, args, run, *, dataset, model):
        import polars as pl
        from lightgbm import Booster

        from ..strategy.model import predict, read_features

        manifest = ModelManifest.model_validate(read(model / "metadata.json"))
        (item,) = manifest.models
        (file,) = item.files
        scores = predict(read_features(dataset), Booster(model_file=str(model / file)), str(item.active_from))
        scores.with_columns(model_version=pl.lit(manifest.version(item))).write_parquet(
            run.data / "scores.parquet"
        )
        rows = [
            {
                "version": manifest.version(item),
                "first": scores["trade_date"].min(),
                "last": scores["trade_date"].max(),
                "samples": len(scores),
            }
        ]
        run.report(TaskReport(tables=[Table.preview("coverage", "Scored samples", rows)]), rows=len(scores))
