"""Route scheduled stages to the application's registered tasks."""

import asyncio
from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo

from reme.app import BaseStep, Ref, Settings, register

from ...components.schedule.base import BaseDailyPlanner


class ClockSettings(Settings):
    mode: Literal["live", "close"]

    def targets(self, registry):
        stages = ("online",) if self.mode == "live" else ("compare", "nightly")
        tasks = registry.backends("task")
        targets = {}
        for stage in stages:
            matches = [name for name, task in tasks.items() if getattr(task, "stage", None) == stage]
            if not matches:
                raise ValueError(f"daily_clock ({self.mode}): missing task for stage {stage}")
            if len(matches) > 1:
                raise ValueError(
                    f"daily_clock ({self.mode}): multiple tasks for stage {stage}: {', '.join(matches)}"
                )
            targets[stage] = matches[0]
        return targets


@register("daily_clock")
class Clock(BaseStep):
    requires_daemon = True
    settings_model = ClockSettings
    planner = Ref(BaseDailyPlanner)

    async def execute(self, ctx):
        now = datetime.now(ZoneInfo("Asia/Shanghai"))
        targets = self.settings.targets(ctx.app.registry)
        active = await ctx.tasks.active()
        pending = await asyncio.to_thread(
            self.planner.pending, now, targets, active, ctx.execution.get("schedule_name")
        )
        for stage, args in pending:
            await ctx.tasks.submit(targets[stage], args=args)
