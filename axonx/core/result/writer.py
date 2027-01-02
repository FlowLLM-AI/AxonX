"""Prepare a single immutable publication. A catalog never scans unpublished drafts."""

from datetime import UTC, datetime
from math import isfinite

from finance_mcp.core.files import checked

from ..schema import Filter, Manifest
from ..schema.artifacts import digest, files_in
from .storage import reference


class Publication:
    def __init__(
        self, directory, strategy, view, slot, day, *, key="", filters=(), strategy_label=None, **metadata
    ):
        self.directory = directory
        self.key = key
        self.path = checked(directory / "results", key)
        self.data = checked(directory / "data", key)
        self.path.mkdir(parents=True, exist_ok=False)
        self.entry = dict(
            **reference(directory),
            strategy=strategy,
            strategy_label=strategy_label,
            view=view,
            slot=slot,
            day=str(day),
            **metadata,
        )
        self.filters = {f.key: f for f in filters}
        self.choices = []
        self._streams = {}

    def choice(self, values):
        if "choice_id" in values:
            raise ValueError("Reserved choice_id")
        token = digest([self.key, values])[:32]
        self.choices.append(dict(choice_id=token, **values))
        for key in values:
            self.filters.setdefault(key, Filter(key=key, label=key))
        return token

    def account(self, token, daily, frames):
        import polars as pl

        dates = [r["trade_date"] for r in daily]
        if (
            not dates
            or dates != sorted(set(dates))
            or dates[-1] != self.entry["day"]
            or not all(isfinite(r["net_value"]) and r["net_value"] > 0 for r in daily)
        ):
            raise ValueError("Invalid daily account")
        for name, table in {"daily": pl.DataFrame(daily, infer_schema_length=None), **frames}.items():
            if name not in ("daily", "orders", "positions", "trades"):
                raise ValueError("Unknown result table")
            if name != "daily" and not {"ts_code", "exit_date" if name == "trades" else "trade_date"} <= set(
                table.columns
            ):
                raise ValueError("Invalid account rows")
            table = table.with_columns(choice_id=pl.lit(token))
            from pyarrow.parquet import ParquetWriter

            arrow = table.to_arrow()
            if name not in self._streams:
                self._streams[name] = ParquetWriter(
                    self.path / f"{name}.parquet", arrow.schema, compression="zstd"
                )
            self._streams[name].write_table(arrow)

    def rankings(self, frame, actions):
        import polars as pl

        compare = self.entry["view"] == "comparison"
        for suffix in ("", "_confirmed") if compare else ("",):
            rank = "rank" + suffix
            side = frame.filter(pl.col(rank).is_not_null())
            keys = [k for k in self.filters if k in frame]
            if (
                not frame.schema[rank].is_integer()
                or side.select(*keys, "ts_code").is_duplicated().any()
                or side.select(*keys, rank).is_duplicated().any()
                or side["ts_code"].null_count()
                or (len(side) and side[rank].min() < 1)
                or any(
                    side[k + suffix].null_count() or not side[k + suffix].is_finite().all()
                    for k in ("score", "pred")
                )
            ):
                raise ValueError("Invalid ranking")
        if not compare and frame["rank"].null_count():
            raise ValueError("Missing ranking")
        frame.write_parquet(self.path / "rankings.parquet")
        actions.write_parquet(self.path / "rebalance.parquet")

    def seal(self):
        for stream in self._streams.values():
            stream.close()
        if self.entry["view"] == "backtest":
            import polars as pl

            if not {"daily", "orders", "positions"} <= self._streams.keys():
                raise ValueError("Missing accounts")
            rows = pl.read_parquet(self.path / "daily.parquet", columns=["choice_id", "trade_date"])
            if rows.is_duplicated().any() or set(rows["choice_id"]) != {r["choice_id"] for r in self.choices}:
                raise ValueError("Invalid account coverage")
        elif self.entry["view"] and not all(
            (self.path / f"{name}.parquet").is_file() for name in ("rankings", "rebalance")
        ):
            raise ValueError("Incomplete ranking")
        files = files_in(self.directory, self.path) | files_in(self.directory, self.data)
        if not files:
            raise ValueError("Empty publication")
        return Manifest(
            **self.entry,
            filters=list(self.filters.values()),
            choices=self.choices,
            files=files,
            published_at=datetime.now(UTC).isoformat(),
        ).model_dump(mode="json", exclude_none=True)
