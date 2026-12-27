from hashlib import sha256

import polars as pl
from finance_mcp.core.files import atomic
from reme.app import register

from axonx.core.tasks.offline import OfflineTask

from ...schema.plan import Plan


@register("a158_train")
class Train(OfflineTask):
    input_model = Plan
    stage = "train"
    views = ()

    def execute_stage(self, ctx, args, run, info):
        from .model import train

        fitted = train(pl.read_parquet(run.artifacts / "features.parquet"), args)
        weights = fitted.model_to_string().encode()
        atomic(run.artifacts / "model.txt", weights)
        info["model_version"] = sha256(weights).hexdigest()
        run.report(
            self.stage, active_from=int(args.cutoff), seed_count=1, model_version=info["model_version"]
        )
