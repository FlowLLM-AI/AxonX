"""Build private drafts. Visibility is decided separately by the result store."""

from datetime import UTC, datetime
from itertools import product
from math import isfinite
from uuid import uuid4

from finance_mcp.utils.files import atomic, read

from ...schema.result import Filter, Manifest
from .storage import reference


class Publication:
    def __init__(self, directory, strategy, view, batch, slot, day, *, filters=(), strategy_label=None):
        self.version = uuid4().hex
        self.path = directory / "results" / self.version
        self.path.mkdir(parents=True)
        self.entry = dict(
            **reference(directory),
            version=self.version,
            strategy=strategy,
            strategy_label=strategy_label,
            view=view,
            batch=batch,
            slot=slot,
            day=str(day),
        )
        self.filters = {item.key: item for item in filters}
        self.choices = []
        self.metadata = {}

    def choice(self, values):
        if "id" in values:
            raise ValueError("Combination ids are assigned by the publisher")
        token = uuid4().hex
        self.choices.append({"id": token, **values})
        for key in values:
            if key not in self.filters:
                label = {"pool": "股票池", "ema": "排序策略", "top": "Top N"}.get(key, key)
                self.filters[key] = Filter(key=key, label=label, unit="%" if key == "ema" else None)
        return token

    def portfolio(self, pool, ema, top, **extra):
        values = {"pool": pool, **({"ema": ema} if ema is not None else {}), "top": top, **extra}
        return self.path / self.choice(values)

    def rankings(self, frame, *, tops, summary, dimensions=(), **metadata):
        import polars as pl

        compare = self.entry["view"] == "comparison"
        keys = list(dimensions)
        if {"top", "id", "rank", "rank_confirmed", "ts_code"} & set(keys) or len(keys) != len(set(keys)):
            raise ValueError("Invalid ranking dimensions")
        if (
            self.entry["view"] == "backtest"
            or frame.is_empty()
            or frame.schema["ts_code"] != pl.String
            or frame["ts_code"].null_count()
            or frame["ts_code"].str.strip_chars().eq("").any()
            or frame.select(*keys, "ts_code").is_duplicated().any()
        ):
            raise ValueError("Expected unique ranked securities")
        if not compare and frame["rank"].null_count():
            raise ValueError("Missing live rank")
        if compare and (
            summary.get("replay") is not True
            or frame.filter(pl.col("rank").is_null() & pl.col("rank_confirmed").is_null()).height
        ):
            raise ValueError("Missing verified comparison")
        for suffix in ["", "_confirmed"] if compare else [""]:
            rank = "rank" + suffix
            side = frame.filter(pl.col(rank).is_not_null())
            if (
                not {"score" + suffix, "pred" + suffix} <= set(frame.columns)
                or side.is_empty()
                or not side.schema[rank].is_integer()
                or side[rank].min() < 1
                or side.select(*keys, rank).is_duplicated().any()
            ):
                raise ValueError("Invalid rankings")
            if side.filter(
                pl.any_horizontal(
                    *[
                        pl.col(col + suffix).is_null() | ~pl.col(col + suffix).is_finite()
                        for col in ("score", "pred")
                    ]
                )
            ).height:
                raise ValueError("Missing ranking value")
        groups = frame.select(keys).unique().sort(keys).to_dicts() if keys else [{}]
        for group, top in product(groups, tops):
            self.choice({**group, "top": top})
        order = keys + ["rank"] + (["rank_confirmed"] if compare else []) + ["ts_code"]
        frame.sort(order, nulls_last=True).write_parquet(self.path / "rankings.parquet")
        atomic(self.path / "summary.json", summary)
        return self.prepare(**metadata, online_version=summary.get("online_version"))

    def prepare(self, **metadata):
        self.metadata = metadata
        return self

    def seal(self):
        """Validate the complete draft before allowing one atomic commit."""
        item = Manifest(
            **self.entry,
            filters=list(self.filters.values()),
            choices=self.choices,
            published_at=datetime.now(UTC).isoformat(),
            **self.metadata,
        )
        if item.view == "backtest":
            validate_accounts(self.path, item.day, self.choices)
        elif not (self.path / "rankings.parquet").is_file() or not (self.path / "summary.json").is_file():
            raise ValueError("Incomplete ranking")
        return item.model_dump(mode="json", exclude_none=True)


def validate_accounts(path, day, choices):
    import polars as pl

    for choice in choices:
        account = path / choice["id"]
        daily = read(account / "daily.json")
        if not daily or any(not {"trade_date", "net_value"} <= row.keys() for row in daily):
            raise ValueError("Incomplete account")
        dates = [row["trade_date"] for row in daily]
        if (
            not all(isinstance(d, str) and len(d) == 8 and d.isdigit() for d in dates)
            or dates != sorted(set(dates))
            or dates[-1] != day
            or any(not isfinite(row["net_value"]) for row in daily)
        ):
            raise ValueError("Unordered account history")
        for key in ("positions", "orders"):
            columns = pl.read_parquet_schema(account / f"{key}.parquet")
            if not {"trade_date", "ts_code"} <= columns.keys():
                raise ValueError("Incomplete account rows")
