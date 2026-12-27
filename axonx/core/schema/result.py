"""A result version owns the available combinations. Clients never select a path."""

from typing import Annotated, Literal

from pydantic import Field, model_validator
from reme.app import Request

from .report import Display, Key, Label, RunName, Scalar, Slot

Version = Annotated[str, Field(pattern="^[0-9a-f]{32}$")]
View = Literal["backtest", "online", "comparison"]
Day = Annotated[str, Field(pattern=r"^\d{8}$")]


class Selection(Request):
    view: View = Field(description="Studio view from list_studio_options.")
    version: Version = Field(description="Published version of the selected view.")
    choice_id: Version = Field(description="ID of a filter combination in that version's choices.")
    day: Day | None = Field(
        None, description="Trading day (YYYYMMDD). Defaults to the latest day in the version."
    )


class Filter(Display):
    labels: dict[str, Label] = Field(default_factory=dict)


class Manifest(Request):
    protocol_version: Literal[1] = 1
    task_name: RunName
    task_id: Key
    version: Version
    view: View
    strategy: Key
    strategy_label: Label | None = None
    batch: Key
    slot: Slot
    slots: list[Slot] | None = None
    day: Day
    published_at: str
    filters: list[Filter]
    choices: list[dict[Key, Scalar]] = Field(min_length=1)
    model_version: Key | None = None
    online_version: Version | None = None
    evidence: Key | None = None
    snapshot: str | None = None

    @model_validator(mode="after")
    def validate_choices(self):
        import re

        if self.slots is not None:
            if self.slot not in self.slots or len(set(self.slots)) != len(self.slots):
                raise ValueError("Invalid publication slots")
            self.slots.sort()
        keys = [f.key for f in self.filters]
        if len(keys) != len(set(keys)) or set(keys) & {
            "id",
            "strategy",
            "batch",
            "slot",
            "day",
            "view",
            "__proto__",
            "constructor",
            "prototype",
        }:
            raise ValueError("Invalid filter keys")
        expected = set(keys) | {"id"}
        ids, combinations = set(), set()
        for row in self.choices:
            token = row.get("id")
            if set(row) != expected or not isinstance(token, str) or not re.fullmatch("[a-f0-9]{32}", token):
                raise ValueError("Invalid combination")
            values = tuple(row[k] for k in keys)
            if token in ids or values in combinations or None in values:
                raise ValueError("Duplicate or empty combination")
            if self.view != "backtest" and (
                "top" not in keys or type(row["top"]) is not int or row["top"] < 1
            ):
                raise ValueError("Invalid rank selection")
            ids.add(token)
            combinations.add(values)
        if self.view != "backtest" and not self.model_version:
            raise ValueError("Missing model version")
        if self.view == "comparison" and not self.online_version:
            raise ValueError("Missing live version")
        return self
