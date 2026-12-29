"""Daily planning windows and per-task resource budgets."""

import os
from typing import Literal

from pydantic import Field, field_validator, model_validator
from reme_app import Request, Settings

from axonx.core.schedule.calendar import TRADING_MINUTES
from axonx.core.schema.report import Key, Slot


class Resources(Settings):
    cpu: int = Field(default=1, gt=0)
    gpu: int = Field(default=0, ge=0)


class Deployment(Request):
    family: Key
    batch: Key
    slots: tuple[Slot, ...] = Field(min_length=1)

    @field_validator("slots")
    @classmethod
    def validate_slots(cls, slots):
        if len(set(slots)) != len(slots) or not set(slots).issubset(TRADING_MINUTES):
            raise ValueError("Unknown or repeated signal time")
        return slots


class PlannerSettings(Settings):
    models: tuple[Deployment, ...] = ()
    capacity: Resources = Field(default_factory=lambda: Resources(cpu=os.cpu_count() or 1))
    resources: dict[str, Resources] = Field(default_factory=dict)
    signal_minutes: int = Field(default=10, ge=1, le=1440)
    close_start: Slot = "0000"
    close_end: Slot = "2359"
    nightly_after: Slot = "0000"

    @field_validator("models")
    @classmethod
    def distinct_batches(cls, models):
        if len({(m.family, m.batch) for m in models}) != len(models):
            raise ValueError("Expected distinct model batches")
        return models

    @model_validator(mode="after")
    def close_window(self):
        if self.close_start > self.close_end:
            raise ValueError("close_start must not be later than close_end")
        return self


class ClockSettings(Settings):
    mode: Literal["live", "close"]

    def targets(self, registry):
        stages = ("online",) if self.mode == "live" else ("compare", "nightly")
        tasks = registry.backends("task")
        targets = {}
        for stage in stages:
            matches = [name for name, task in tasks.items() if getattr(task, "stage", None) == stage]
            if not matches:
                raise ValueError(f"Daily schedule ({self.mode}): missing task for stage {stage}")
            if len(matches) > 1:
                raise ValueError(
                    f"Daily schedule ({self.mode}): multiple tasks for stage {stage}: {', '.join(matches)}"
                )
            targets[stage] = matches[0]
        return targets
