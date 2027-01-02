from finance_mcp.core.files import atomic, read
from reme_app import register

from axonx.core.schema import Model, ModelManifest
from axonx.core.schema.artifacts import checksum
from axonx.core.tasks import TRAIN, OfflineTask

from ..schema import TrainRequest


@register("a158_train")
class A158TrainTask(OfflineTask):
    contract = TRAIN
    dependencies = ("lightgbm",)
    input_model = TrainRequest

    def execute_stage(self, ctx, args, run, *, dataset):
        from ..strategy.model import read_features, train

        if args.cutoff > read(dataset / "args.json")["end"]:
            raise ValueError("Activation outside dataset")
        fitted = train(read_features(dataset), args)
        file = run.data / "model.txt"
        atomic(file, fitted.model_to_string().encode())
        item = Model(active_from=int(args.cutoff), files={"data/model.txt": checksum(file)})
        run.report(active_from=int(args.cutoff), seed_count=1)
        return ModelManifest(models=[item])
