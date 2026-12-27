from hashlib import sha256

import polars as pl
from reme.app import register

from axonx.core.tasks.offline import OfflineTask

from ...schema.plan import Plan


@register("a158_predict")
class Predict(OfflineTask):
    input_model = Plan
    stage = "predict"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        from lightgbm import Booster

        from ..train.model import predict

        weights = (run.artifacts / "model.txt").read_bytes()
        if sha256(weights).hexdigest() != info["model_version"]:
            raise ValueError("Unexpected model version")
        frame = pl.read_parquet(run.artifacts / "features.parquet")
        scores = predict(frame, Booster(model_str=weights.decode()), args.cutoff)
        scores.write_parquet(run.artifacts / "scores.parquet")
        run.report(self.stage, rows=len(scores))
