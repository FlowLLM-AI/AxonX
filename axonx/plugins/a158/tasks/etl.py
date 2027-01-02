from reme_app import register

from axonx.core.schedule import market
from axonx.core.schema import DatasetSchema, FieldSchema
from axonx.core.tasks import ETL, OfflineTask

from ..schema import DatasetRequest


@register("a158_etl")
class A158ETLTask(OfflineTask):
    input_model = DatasetRequest
    contract = ETL

    def prepare(self, ctx, args, run):
        from ..data.dataset import TABLES

        self.snap = market(ctx.inputs["market_root"]).snapshot(TABLES, end=args.end)
        run.record.snapshot = {"market": self.snap.version}
        return args

    def execute_stage(self, ctx, args, run):
        from ..data.dataset import build
        from ..data.features import FEATURES
        from ..data.labels import KEYS, validate_keys

        frame, quotes = build(self.snap, args.end)
        validate_keys(frame)
        validate_keys(quotes)
        frame.write_parquet(run.data / "features.parquet")
        quotes.write_parquet(run.data / "quotes.parquet")
        run.report(feature_count=len(FEATURES), rows=len(frame), valid_labels=frame["label_valid"].sum())

        def fields(names, representation=None):
            return [
                FieldSchema(name=name, dtype=str(frame.schema[name]).lower(), representation=representation)
                for name in names
            ]

        return DatasetSchema(
            keys=fields(KEYS),
            features=fields(FEATURES, "dense"),
            labels=fields(["label_return"]),
            metadata=fields(k for k in frame.columns if k not in (*KEYS, *FEATURES, "label_return")),
        )
