from reme_app import register

from axonx.core.tasks import EVALUATE, OfflineTask

from ..schema import EvaluationRequest


@register("a158_evaluate")
class A158EvaluateTask(OfflineTask):
    contract = EVALUATE
    input_model = EvaluationRequest

    def execute_stage(self, ctx, args, run, *, dataset, prediction):
        import polars as pl

        from ..data.labels import KEYS
        from ..strategy.evaluation import evaluate, report

        raw = pl.read_parquet(prediction / "data/scores.parquet")
        labels = pl.read_parquet(
            dataset / "data/features.parquet", columns=[*KEYS, "label_return", "label_valid"]
        )
        daily = evaluate(raw, labels, list(KEYS), args, ctx.check_cancelled)
        daily.write_parquet(run.data / "daily.parquet")
        run.report(
            report(daily),
            days=len(daily),
            total=daily["total"].sum(),
            valid=daily["valid"].sum(),
            first=daily["trade_date"].min(),
            last=daily["trade_date"].max(),
            horizon_sessions=1,
        )
