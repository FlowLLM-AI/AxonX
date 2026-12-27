import polars as pl

from . import features as f
from . import market as m
from .labels import KEYS, fixed_labels

TABLES = ("daily", "adj_factor", "trade_cal", "namechange", "stock_basic", "stk_limit", "index_weight")


def build(snapshot, end):
    def files(name):
        return [snapshot.path(name, day) for day in sorted(snapshot.partitions[name])]

    quotes = m.load_market_data(files("daily"), files("adj_factor"))
    m.validate_market_data(quotes)
    calendar, stocks, names = m.load_reference_data(
        *(snapshot.path(k) for k in ("trade_cal", "stock_basic", "namechange"))
    )
    calendar = m.align_calendar(quotes, calendar, end)
    if len(calendar) != quotes["trade_date"].n_unique():
        raise ValueError("Missing open session in daily quotes")
    bounds, _ = m.infer_lifecycle_bounds(quotes, stocks)
    frame = m.assemble_trading_panel(quotes, bounds, calendar)
    frame = m.join_historical_names_and_limits(frame, names, m.load_price_limits(files("stk_limit")))
    frame = m.attach_market_flags(m.apply_price_limits(frame, m.ST_LIMIT_CHANGE_DATE), f.HISTORY_DAYS, 0.8)
    frame = f.rolling_inputs(f.price_features(frame))
    for window in f.WINDOWS:
        cols = [name + str(window) for name in f.ROLLING]
        frame = frame.hstack(f.rolling_features(frame.lazy(), window).select(cols).collect())
    frame = m.join_index_weights(frame, *m.load_index_weights(files("index_weight")))
    c = pl.col
    quoted = (c("_has_market_data") & c("_close").is_finite() & (c("_close") > 0)).fill_null(False)
    valid = quoted & c("_has_valid_limits")
    frame = frame.with_columns(
        pl.lit("1500").alias("trade_time"),
        (valid & ~c("is_st") & ~c("is_delisting") & (c("close") < c("up_limit") - 1e-6))
        .fill_null(False)
        .alias("can_buy"),
        (valid & (c("close") > c("down_limit") + 1e-6)).fill_null(False).alias("can_sell"),
        pl.when(quoted).then(pl.lit("quoted")).otherwise(pl.lit("missing_data")).alias("market_status"),
    )
    prices = frame.select(
        *KEYS,
        c("close").alias("price"),
        c("adj_factor").alias("adjustment_factor"),
        "can_buy",
        "can_sell",
        "market_status",
    )
    dataset = (
        frame.filter("_has_market_data")
        .select(
            *KEYS,
            "index_weight_hs300",
            c("close").alias("signal_price"),
            c("adj_factor").alias("signal_adjustment_factor"),
            (c("can_buy") & c("is_buyable_at_signal")).alias("is_buyable_at_signal"),
            *(c(raw).alias(name) for raw, name in zip(f.RAW_FEATURES, f.FEATURES, strict=True)),
        )
        .sort(KEYS)
    )
    labels = fixed_labels(dataset.select(*KEYS, "signal_price", "signal_adjustment_factor"), prices, calendar)
    return dataset.join(labels, on=KEYS, validate="1:1"), prices
