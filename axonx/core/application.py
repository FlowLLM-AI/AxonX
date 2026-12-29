"""AxonX assembles Studio, scheduling and the selected strategy plugins."""

from pydantic import Field, field_validator
from reme_app import Application as BaseApplication
from reme_app import RuntimeConfig, Workspace

from .._version import __version__
from .components.schedule import local as planners
from .components.studio import local as readers
from .result.storage import validate_task_name
from .schedule import market_root
from .steps import clock
from .steps.studio import data, options, runs
from .tasks import BaseTask, ResearchTask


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
    def validate_config(cls, config, paths, *, registry, mode):
        for name, task in registry.backends("task").items():
            if issubclass(task, BaseTask):
                validate_task_name(name)
        for job in config.jobs.values():
            if not job.enabled:
                continue
            for step in job.bindings():
                if registry.get("step", step["backend"]) is clock.Clock:
                    if mode != "managed":
                        raise ValueError("daily_clock requires a managed service")
                    clock.ClockSettings.model_validate(step.get("settings", {})).targets(registry)

    @classmethod
    def task_inputs(cls, task, config, paths):
        """Resolve market and deployment inputs before starting the task process."""
        stage = getattr(task, "stage", None)
        daily = stage in {"online", "compare", "nightly"}
        if not daily and stage != "etl" and not issubclass(task, ResearchTask):
            return {}
        inputs = {"market_root": str(market_root(config, paths))}
        if daily:
            planner = config.components.get("daily_planner", {}).get("default")
            if planner is None:
                raise ValueError(f"{stage} requires daily_planner.default")
            inputs["daily_planner"] = {
                key: planner.settings[key]
                for key in ("research_workspace", "models")
                if key in planner.settings
            }
        return inputs
