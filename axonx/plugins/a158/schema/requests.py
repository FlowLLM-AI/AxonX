from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, Field, model_validator

from axonx.core.tasks import StageRequest


def day(value):
    if len(value) != 8 or not value.isdigit():
        raise ValueError("Expected YYYYMMDD")
    date.fromisoformat(value)
    return value


Day = Annotated[str, AfterValidator(day), BeforeValidator(lambda v: str(v) if type(v) == int else v)]


class DatasetRequest(StageRequest):
    end: Day


class TrainRequest(StageRequest):
    start: Day = "20150101"
    cutoff: Day
    rounds: int = Field(default=100, ge=1)

    @model_validator(mode="after")
    def interval(self):
        if self.start >= self.cutoff:
            raise ValueError("Invalid training interval")
        return self


class TopRequest(StageRequest):
    tops: tuple[Annotated[int, Field(gt=0, le=100)], ...] = (5, 10, 20)

    @model_validator(mode="after")
    def distinct(self):
        if not self.tops or len(set(self.tops)) != len(self.tops):
            raise ValueError("Invalid Top N")
        return self


class EvaluationRequest(TopRequest):
    groups: int = Field(default=0, ge=0, le=100)


class BacktestRequest(TopRequest):
    buy_cost_rate: float = Field(default=0.0005, ge=0, lt=1)
    sell_cost_rate: float = Field(default=0.0015, ge=0, lt=1)
