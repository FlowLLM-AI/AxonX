"""Rank user-supplied signals in a custom AxonX task."""

from datetime import datetime

import polars as pl

import axonx

__all__ = ["Rank"]


class Signals(axonx.TaskInput):
    day: str
    scores: dict[str, float]


@axonx.register("rank_signals")
class Rank(axonx.Task):
    input_model = Signals
    strategy = "example"

    def compute(self, ctx, args, folder):
        datetime.strptime(args.day, "%Y%m%d")
        rows = pl.DataFrame({"ts_code": list(args.scores), "pred": list(args.scores.values())})
        ranking = (
            rows.sort(["pred", "ts_code"], descending=[True, False])
            .with_row_index("rank", offset=1)
            .with_columns(pool=pl.lit("all"), ema_percent=pl.lit(0), score=pl.col("pred"))
        )
        return self.publication(ctx, args, "online", args.day).rankings(
            ranking, tops=[5, 10], summary={"count": len(rows)}
        )
