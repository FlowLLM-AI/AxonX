"""Freeze task identities when assembling a deployment, including child invocations."""

from importlib.metadata import PackageNotFoundError, version
from importlib.util import find_spec
from pathlib import Path

from reme_app import Application
from reme_app.task.catalog import TaskCatalog

from .._version import __version__
from .result.storage import validate_task_name
from .schedule import clock
from .schema import ResearchConfig
from .schema.artifacts import checksum, digest
from .tasks import BaseTask


def bindings(registry):
    catalog = TaskCatalog(registry)
    roots = {}
    result = {}
    for name, task in catalog.types.items():
        if not issubclass(task, BaseTask):
            continue
        validate_task_name(name)
        binding = catalog.declarations[name]
        # Hash shared code once per package and the selected task module per registration.
        module = task.__module__
        package = module.split(".tasks.")[0] if ".tasks." in module else module.rpartition(".")[0]
        sources = {}
        for root in {"axonx.core", package}:
            if root not in roots:
                spec = find_spec(root) if root else None
                folder = Path(spec.origin).parent if spec and spec.origin else None
                roots[root] = (
                    digest(
                        {
                            str(p.relative_to(folder)): checksum(p)
                            for p in sorted([*folder.rglob("*.py"), *folder.rglob("*.json")])
                            if root == "axonx.core" or "tasks" not in p.relative_to(folder).parts
                        }
                    )
                    if folder
                    else None
                )
            sources[root] = roots[root]
        source = find_spec(module)
        sources[module] = checksum(Path(source.origin)) if source and source.origin else None
        for dep in ("pyarrow", "reme-app", "finance-mcp", "polars", "numpy", "pydantic", *task.dependencies):
            try:
                sources[dep] = version(dep)
            except PackageNotFoundError:
                sources[dep] = None
        result[name] = {**binding, "implementation": digest(sources), "cacheable": all(sources.values())}
    return result


class AxonXApp(Application):
    app_name = "axonx"
    default_port = 8081
    logo = "AxonX"
    version = __version__
    defaults = "axonx:builtin/config/default.yaml"
    web_assets = "axonx:static"
    config_model = ResearchConfig
    backends = (clock,)

    @classmethod
    def select_preset(cls, options):
        return None if "plugins" in options else super().select_preset(options)

    @classmethod
    def configure(cls, merged, assembly):
        if "registrations" in merged:
            raise ValueError("Task registrations are provided by the host")
        merged["registrations"] = bindings(assembly.registry)

    @classmethod
    def validate_config(cls, config, paths, *, registry, mode):
        if config.registrations != bindings(registry):
            raise ValueError("Task registrations or implementations changed")
        for job in config.jobs.values():
            if job.enabled:
                for binding in job.bindings():
                    step = registry.get("step", binding["backend"])
                    if validate := getattr(step, "validate_deployment", None):
                        validate(binding.get("settings", {}), registry=registry, mode=mode)

    @classmethod
    def task_inputs(cls, task, config, paths):
        if not issubclass(task, BaseTask):
            return {}
        return {
            "tasks": config.registrations,
            "instance": config.workspace.instance,
            **task.inputs(config, paths),
        }
