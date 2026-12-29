"""Rank buyable stocks within each investment pool."""

import polars as pl


def rank(scores: pl.DataFrame) -> pl.DataFrame:
    scores = scores.filter("is_buyable_at_signal")
    return pl.concat(
        [
            scores.with_columns(pool=pl.lit("all")),
            scores.filter(pl.col("index_weight_hs300") > 0).with_columns(pool=pl.lit("hs300")),
        ]
    ).sort(["pool", "trade_date", "pred", "ts_code"], descending=[False, False, True, False])
