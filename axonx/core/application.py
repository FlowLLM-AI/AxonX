"""Assemble selected plugins and pass resolved inputs to task processes."""

from reme_app import Application

from .._version import __version__
from .result.storage import validate_task_name
from .schema import ResearchConfig
from .tasks import BaseTask, ResearchTask


class AxonXApp(Application):
    app_name = "axonx"
    default_port = 8081
    logo = "AxonX"
    version = __version__
    defaults = "axonx:builtin/config/default.yaml"
    web_assets = "axonx:static"
    config_model = ResearchConfig

    @classmethod
    def select_preset(cls, options):
        """An explicit plugin list can run without the Studio web service."""
        return None if "plugins" in options else super().select_preset(options)

    @classmethod
    def validate_config(cls, config, paths, *, registry, mode):
        for name, task in registry.backends("task").items():
            if issubclass(task, (BaseTask, ResearchTask)):
                validate_task_name(name)
        for job in config.jobs.values():
            if not job.enabled:
                continue
            for binding in job.bindings():
                step = registry.get("step", binding["backend"])
                if validate := getattr(step, "validate_deployment", None):
                    validate(binding.get("settings", {}), registry=registry, mode=mode)

    @classmethod
    def task_inputs(cls, task, config, paths):
        """Let each task declare the deployment inputs it needs in its process."""
        if issubclass(task, (BaseTask, ResearchTask)):
            return task.inputs(config, paths)
        return {}
