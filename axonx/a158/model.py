import math
from hashlib import sha256

import lightgbm as lgb
import polars as pl
from finance_mcp.utils.files import atomic, read

from .features import FEATURES
from .labels import transform_labels
from .reference import QLIB_PARAMETERS


def matrix(frame):
    values = frame.select(FEATURES)
    return values.select(pl.when(pl.all().is_finite()).then(pl.all())).to_numpy()


def prepare(folder, frame, args):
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
    path = folder / "model.txt"
    manifest = folder / "model.json"
    digest = sha256(
        frame.select("ts_code", "trade_date", "label_return_" + args.label, *FEATURES)
        .hash_rows()
        .to_numpy()
        .tobytes()
    ).hexdigest()
    params = dict(
        inputs=digest,
        cutoff=args.cutoff,
        start=args.start,
        rounds=args.rounds,
        preset=args.preset,
        label=args.label,
    )
    if args.refresh:
        if not path.exists() or read(manifest, {}) != dict(
            params, model=sha256(path.read_bytes()).hexdigest()
        ):
            raise ValueError("Training inputs changed or model missing. Run explicit training.")
        return dict(reused=True)
    fitted = train(frame, args)
    atomic(path, fitted.model_to_string().encode())
    atomic(manifest, dict(params, model=sha256(path.read_bytes()).hexdigest()))
    return dict(iterations=fitted.current_iteration())


def train(frame, args):
    c = pl.col
    dates = frame["trade_date"].unique().sort().to_list()
    if len(dates) < 3:
        raise ValueError("Need at least three eligible training sessions")
    split = dates[-math.ceil(len(dates) * 0.10)]

    def dataset(data):
        return lgb.Dataset(
            matrix(data), label=data["label_return_" + args.label].to_numpy(), feature_name=list(FEATURES)
        )

    params = dict(
        objective="regression",
        metric=["l2", "l1"],
        seed=42,
        num_threads=4,
        force_col_wise=True,
        feature_fraction_seed=42,
        bagging_seed=42,
        data_random_seed=42,
        deterministic=True,
        verbosity=-1,
        learning_rate=0.03,
        feature_fraction=0.9,
        bagging_fraction=0.9,
        bagging_freq=1,
    )
    if args.preset == "qlib":
        params.update(QLIB_PARAMETERS)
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
    return rows.select(
        "ts_code", "trade_date", "index_weight_hs300", "is_buyable_at_signal", "label_return"
    ).with_columns(pl.Series("pred", model.predict(matrix(rows), num_threads=4)))
