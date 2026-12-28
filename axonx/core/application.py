"""AxonX assembles Studio, scheduling and the selected strategy plugins."""

from pydantic import Field, field_validator
from reme.app import Application as BaseApplication
from reme.app import RuntimeConfig, Workspace

from .._version import __version__
from .components.schedule import local as planners
from .components.studio import local as readers
from .result.storage import validate_task_name
from .steps import clock
from .steps.studio import data, options, runs
from .tasks import OFFLINE, BaseTask, OfflineTask


class ResearchWorkspace(Workspace):
    market_root: str | None = None

    @field_validator("market_root")
    @classmethod
    def market_directory(cls, value):
        if value is not None and (not value.strip() or "\x00" in value):
            raise ValueError("expected a market directory path or null")
        return value


class ResearchConfig(RuntimeConfig):
    workspace: ResearchWorkspace = Field(default_factory=ResearchWorkspace)


class Application(BaseApplication):
    app_name = "axonx"
    logo = "AxonX"
    version = __version__
    defaults = "axonx:builtin/config/default.yaml"
    web_assets = "axonx:static"
    config_model = ResearchConfig
    backends = (readers, planners, data, options, runs, clock)

    @classmethod
    def plan(cls, config, managed=False, **options):
        plan = super().plan(config, managed, **options)
        for name, task in plan.registry.backends("task").items():
            if issubclass(task, BaseTask):
                validate_task_name(name)
        for job in plan.config.jobs.values():
            if not job.enabled:
                continue
            for step in job.bindings():
                if plan.registry.get("step", step["backend"]) is clock.Clock:
                    if not managed:
                        raise ValueError("daily_clock requires a managed service")
                    clock.ClockSettings.model_validate(step.get("settings", {})).targets(plan.registry)
        return plan

    @classmethod
    def task_sequences(cls, registry):
        """Compose only the offline stages registered by the same plugin."""
        groups = {}
        for name, task in registry.backends("task").items():
            if not issubclass(task, OfflineTask) or not task.direct:
                continue
            source = registry.source("task", name)
            if source in {"app", "builtin"}:
                continue
            stages = groups.setdefault(source, {})
            if task.stage in stages:
                raise ValueError(f"{source}: multiple tasks for offline stage {task.stage}")
            stages[task.stage] = name
        return {
            f"{source}_research": tuple(stages[stage] for stage in OFFLINE)
            for source, stages in groups.items()
            if all(stage in stages for stage in OFFLINE)
        }
