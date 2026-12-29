from datetime import date
from typing import Literal

from pydantic import Field, field_validator, model_validator
from reme_app import Request


class Plan(Request):
    family: Literal["a158"] = "a158"
    batch: str = Field(default="a158", pattern="^[a-zA-Z0-9_-]{1,48}$")
    slot: Literal["1500"] = "1500"
    start: str = "20150101"
    cutoff: str
    end: str
    rounds: int = Field(default=100, ge=1)
    tops: tuple[int, ...] = (5, 10, 20)

    @field_validator("start", "cutoff", "end", mode="before", json_schema_input_type=str | int)
    @classmethod
    def normalize_date(cls, value):
        return str(value) if type(value) is int else value

    @model_validator(mode="after")
    def validate_dates(self):
        for value in (self.start, self.cutoff, self.end):
            if len(value) != 8 or not value.isdigit():
                raise ValueError("Use YYYYMMDD dates")
            date.fromisoformat(value)
        if not self.start < self.cutoff <= self.end:
            raise ValueError("Invalid training interval")
        if not self.tops or len(set(self.tops)) != len(self.tops) or not all(0 < n <= 100 for n in self.tops):
            raise ValueError("Invalid Top N")
        return self
