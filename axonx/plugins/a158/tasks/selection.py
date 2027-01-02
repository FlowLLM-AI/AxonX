from reme_app import register

from axonx.core.schema.report import Table, TaskReport
from axonx.core.tasks import SELECTION, OfflineTask


@register("a158_selection")
class A158SelectionTask(OfflineTask):
    contract = SELECTION

    def execute_stage(self, ctx, args, run, *, dataset, prediction):
        import polars as pl

        from ..data.labels import KEYS
        from ..strategy.selection import rank

        raw = pl.read_parquet(prediction / "data/scores.parquet")
        info = pl.read_parquet(
            dataset / "data/features.parquet", columns=[*KEYS, "is_buyable_at_signal", "index_weight_hs300"]
        )
        scores = raw.join(info, on=KEYS, how="left", validate="1:1")
        if scores["is_buyable_at_signal"].null_count():
            raise ValueError("Missing selection inputs")
        ranks = rank(scores).with_columns(rank=pl.col("ts_code").cum_count().over("pool", "trade_date"))
        ranks.select(*KEYS, "pool", "rank", "pred").write_parquet(run.data / "ranks.parquet")
        pl.DataFrame({"trade_date": sorted(set(scores["trade_date"]))}).write_parquet(
            run.data / "sessions.parquet"
        )
        ranked = ranks
        dates = ranked["trade_date"].unique().sort()
        tables = []
        if len(dates):
            by = ["pool"]
            keys = [*by, "ts_code"]
            current = (
                ranked.filter(pl.col("trade_date") == dates[-1])
                .sort([*by, "rank"])
                .group_by(by, maintain_order=True)
                .head(5)
            )
            if len(dates) > 1:
                old = ranked.filter(pl.col("trade_date") == dates[-2]).select(
                    *keys, pl.col("rank").alias("previous_rank")
                )
                current = current.join(old, on=keys, how="left", maintain_order="left")
            rows = current.select(
                *by, "ts_code", "rank", "pred", *["previous_rank"] if len(dates) > 1 else []
            ).to_dicts()
            tables.append(Table.preview("candidates", f"Candidates · {dates[-1]}", rows))
        run.report(TaskReport(tables=tables), rows=len(ranks), pools=2)
