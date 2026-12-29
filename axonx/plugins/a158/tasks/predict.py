from hashlib import sha256

from reme_app import register

from axonx.core.tasks import OfflineTask

from ..schema import Plan


@register("a158_predict")
class A158PredictTask(OfflineTask):
    input_model = Plan
    stage = "predict"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        import polars as pl
        from lightgbm import Booster

        from ..strategy.model import predict

        weights = (run.artifacts / "model.txt").read_bytes()
        if sha256(weights).hexdigest() != info["model_version"]:
            raise ValueError("Unexpected model version")
        frame = pl.read_parquet(run.artifacts / "features.parquet")
        scores = predict(frame, Booster(model_str=weights.decode()), args.cutoff)
        scores.write_parquet(run.artifacts / "scores.parquet")
        run.report(self.stage, rows=len(scores))
