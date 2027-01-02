import math

import lightgbm as lgb
import polars as pl

from ..data.features import FEATURES
from ..data.labels import transform_labels


def matrix(frame):
    values = frame.select(FEATURES)
    return values.select(pl.when(pl.all().is_finite()).then(pl.all())).to_numpy()


def train(frame, args):
    c = pl.col
    frame = frame.filter(
        c("is_buyable_at_signal")
        & c("label_valid")
        & (c("trade_date") >= args.start)
        & (c("label_target_date") < args.cutoff)
        & c("label_return").is_finite()
    )
    v = c("label_return")
    frame = frame.filter(
        v.is_between(*(v.quantile(q, interpolation="linear").over("trade_date") for q in (0.025, 0.975)))
    )
    frame = transform_labels(frame, reference=pl.lit(True), winsorize_tail=0.025).sort(
        "trade_date", "ts_code"
    )
    dates = frame["trade_date"].unique().sort().to_list()
    if len(dates) < 3:
        raise ValueError("Need at least three eligible training sessions")
    split = dates[-math.ceil(len(dates) * 0.10)]

    def dataset(data):
        return lgb.Dataset(
            matrix(data), label=data["label_return_rank"].to_numpy(), feature_name=list(FEATURES)
        )

    params = {
        "objective": "regression",
        "metric": ["l2", "l1"],
        "seed": 42,
        "num_threads": 4,
        "force_col_wise": True,
        "feature_fraction_seed": 42,
        "bagging_seed": 42,
        "data_random_seed": 42,
        "deterministic": True,
        "verbosity": -1,
        "learning_rate": 0.03,
        "feature_fraction": 0.9,
        "bagging_fraction": 0.9,
        "bagging_freq": 1,
    }
    fit = dataset(frame.filter(c("label_target_date") < split))
    validation = dataset(frame.filter(c("trade_date") >= split))
    trial = lgb.train(
        params, fit, args.rounds, valid_sets=[validation], callbacks=[lgb.early_stopping(50, verbose=False)]
    )
    return lgb.train(params, dataset(frame), trial.best_iteration)


def predict(frame, model, cutoff):
    if model.feature_name() != list(FEATURES):
        raise ValueError("Model column order differs from Alpha158")
    rows = frame.filter(pl.col("trade_date") >= cutoff)
    if rows.is_empty():
        raise ValueError("No prediction sessions")
    return rows.select("ts_code", "trade_date", "trade_time").with_columns(
        pl.Series("pred", model.predict(matrix(rows), num_threads=4))
    )


def read_features(folder):
    from finance_mcp.core.files import read

    from axonx.core.schema import DatasetSchema

    info = DatasetSchema.model_validate(read(folder / "metadata.json"))
    data = pl.read_parquet(folder / "data/features.parquet")
    if info.columns != list(FEATURES) or any(
        str(data.schema[f.name]).lower() != f.dtype for f in info.features
    ):
        raise ValueError("Feature definition mismatch")
    return data
