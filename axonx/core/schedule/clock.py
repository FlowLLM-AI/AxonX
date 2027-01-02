"""Submit the registered tasks for each configured daily schedule."""

import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

from reme_app import BaseStep, JobContext, Ref, Settings, register

from .planner import BaseDailyPlanner


class ClockSettings(Settings):
    plugin: str
    tasks: dict[str, str]

    def targets(self, registry):
        if not self.tasks:
            raise ValueError("No scheduled tasks")
        for stage, name in self.tasks.items():
            task = registry.get("task", name)
            if registry.source("task", name) != self.plugin or getattr(task, "stage", None) != stage:
                raise ValueError(f"Invalid scheduled target {name} for {stage}")
        return self.tasks


@register("daily_clock_step")
class DailyClockStep(BaseStep):
    requires_daemon = True
    settings_model = ClockSettings
    planner = Ref(BaseDailyPlanner)

    @classmethod
    def validate_deployment(cls, settings, *, registry, mode):
        if mode != "managed":
            raise ValueError(f"{cls.__name__} requires a managed service")
        cls.settings_model.model_validate(settings).targets(registry)

    async def execute(self, ctx: JobContext):
        now = datetime.now(ZoneInfo("Asia/Shanghai"))
        targets = self.settings.targets(ctx.app.registry)
        active = await ctx.tasks.active()
        pending = await asyncio.to_thread(
            self.planner.pending, now, targets, active, ctx.execution.get("schedule_name")
        )
        for stage, args in pending:
            await ctx.tasks.submit(targets[stage], args=args)
