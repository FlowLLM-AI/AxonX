"""Only the result owner and a choice identify a public selection."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from .artifacts import Digest
from .report import Display, Key, Label, Scalar, Slot, TaskRef

View = Literal["backtest", "online", "comparison"]
Day = Annotated[str, Field(pattern=r"^\d{8}$")]


class Filter(Display):
    labels: dict[str, Label] = Field(default_factory=dict)


class Manifest(TaskRef):
    view: View | None = None
    strategy: Key
    strategy_label: Label | None = None
    slot: Slot
    day: Day
    published_at: str
    filters: list[Filter]
    choices: list[dict[Key, Scalar]]
    model_version: Key | None = None
    files: dict[str, Digest]
    inputs: dict = Field(default_factory=dict)
    summary: dict = Field(default_factory=dict)
    unavailable: dict[Key, Label] = Field(default_factory=dict)
    previous: dict[Key, dict] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_choices(self):
        keys = [f.key for f in self.filters]
        if len(keys) != len(set(keys)) or set(keys) & {
            "choice_id",
            "task_name",
            "task_id",
            "model_version",
            "publication",
            "strategy",
            "view",
            "slot",
            "day",
            "__proto__",
            "constructor",
            "prototype",
        }:
            raise ValueError("Invalid filter keys")
        if self.view and not self.choices:
            raise ValueError("Empty publication")
        ids = set()
        combinations = set()
        for row in self.choices:
            token = row.get("choice_id")
            if set(row) != set(keys) | {"choice_id"} or not isinstance(token, str) or not token.isalnum():
                raise ValueError("Invalid combination")
            values = tuple(row[k] for k in keys)
            if token in ids or values in combinations or None in values:
                raise ValueError("Duplicate or empty combination")
            if self.view in ("online", "comparison") and (
                type(row.get("top")) != int or row["top"] < 1 or not self.model_version
            ):
                raise ValueError("Missing ranking parameters")
            ids.add(token)
            combinations.add(values)
        if (self.unavailable.keys() | self.previous.keys()) - ids:
            raise ValueError("Unknown account")
        if self.view == "comparison" and (
            self.summary.get("replay") is not True or not self.inputs.get("online")
        ):
            raise ValueError("Missing original publication")
        return self
