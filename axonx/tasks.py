from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo

from flowllm import BaseStep, register
from pydantic import Field, model_validator

from axonx.research import market, submit

from .a158.research import STAGES, compare, pipeline
from .task import Task, TaskInput

__all__ = ["ETL", "Train", "Predict", "Portfolio", "Backtest", "Research", "Analysis", "Compare", "Refresh"]


class Plan(TaskInput):
    slot: Literal["1500"] = "1500"
    batch: str = Field(default="a158", pattern=r"^[a-zA-Z0-9_-]{1,48}$")
    start: str = Field(default="20150101", pattern=r"^\d{8}$")
    cutoff: str = Field(default="20230101", pattern=r"^\d{8}$")
    end: str = Field(default="99999999", pattern=r"^\d{8}$")
    label: Literal["rank", "csz"] = "rank"
    preset: Literal["axonx", "qlib"] = "axonx"
    rounds: int = Field(default=1000, ge=1)
    refresh: bool = False
    holding_days: int = Field(default=1, ge=1)
    tops: list[int] = Field(default_factory=lambda: [1, 2, 3, 5, 10, 20, 30], min_length=1)

    @model_validator(mode="after")
    def validate_plan(self):
        for value in (self.start, self.cutoff, self.end):
            if value != "99999999":
                datetime.strptime(value, "%Y%m%d")
        if (
            not self.start < self.cutoff <= self.end
            or len(set(self.tops)) != len(self.tops)
            or any(not 1 <= n <= 100 for n in self.tops)
        ):
            raise ValueError("Invalid dates or TopN")
        return self


class Stage(Task):
    strategy = "a158"
    input_model = Plan

    def compute(self, ctx, args, folder):
        if self.stages == ("compare",):
            return compare(ctx, args, folder)
        return pipeline(ctx, args, folder, self.stages)


@register("a158_etl")
class ETL(Stage):
    stages = ("etl",)


@register("a158_train")
class Train(Stage):
    stages = ("train",)


@register("a158_predict")
class Predict(Stage):
    stages = ("predict",)


@register("a158_portfolio")
class Portfolio(Stage):
    stages = ("portfolio",)


@register("a158_backtest")
class Backtest(Stage):
    stages = ("backtest",)


@register("a158_analysis")
class Analysis(Stage):
    stages = ("analysis",)


@register("a158_compare")
class Compare(Stage):
    stages = ("compare",)


@register("a158_research")
class Research(Stage):
    stages = STAGES


@register("a158_refresh")
class Refresh(BaseStep):
    async def execute(self):
        ctx = self.context
        day = datetime.now(ZoneInfo("Asia/Shanghai")).strftime("%Y%m%d")
        store = market(ctx.app.paths)
        if not all(store.info(k) for k in ("trade_cal", "stock_basic", "namechange")) or not store.days(
            "index_weight", end=day
        ):
            return
        if all(store.info(k, day) for k in ("daily", "adj_factor", "stk_limit")):
            ctx.response.answer = await submit(ctx, "a158_research", dict(self.plan, end=day, refresh=True))
