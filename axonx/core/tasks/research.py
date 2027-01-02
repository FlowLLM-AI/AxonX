"""Bind a plugin recipe to trusted implementations, then execute both independent branches."""

from pydantic import Field
from reme_app import Request
from reme_app.config import resource
from reme_app.task.catalog import TaskCatalog

from ..schedule import market_root
from ..schema.report import Key
from .base import BaseTask
from .offline import STAGES


class Step(Request):
    task_name: Key | None = None
    args: dict = Field(default_factory=dict)
    force: bool | None = None


class ResearchRequest(Request):
    tasks: dict[str, Step] = Field(default_factory=dict)


class ResearchTask(BaseTask):
    input_model = ResearchRequest
    stage = "research"
    recipe: str

    @classmethod
    def inputs(cls, config, paths):
        return {"research": resource(cls.recipe), "market_root": str(market_root(config, paths))}

    def resolve(self, ctx, request, plugin):
        tasks = ResearchRequest.model_validate(ctx.inputs["research"]).tasks
        if tasks.keys() != STAGES.keys() or request.tasks.keys() - tasks.keys():
            raise ValueError("Invalid research stages")
        declarations = ctx.inputs["tasks"]
        catalog = TaskCatalog(declarations=declarations)
        for key, stage in STAGES.items():
            default = tasks[key]
            override = request.tasks.get(key, Step())
            name = override.task_name or default.task_name
            if name not in declarations or declarations[name]["source"] != plugin:
                raise ValueError(f"Unknown implementation for {key}")
            task = catalog.get(name)
            if getattr(task, "contract", None) != stage:
                raise ValueError("Wrong stage")
            original = default.args if name == default.task_name else {}
            params = task.input_model.override(original, override.args)
            if {"force", "upstream"} & params.keys():
                raise ValueError("Control fields are not stage arguments")
            task.input_model.model_validate(params)
            tasks[key] = Step(
                task_name=name, args=params, force=default.force if override.force is None else override.force
            )
        return tasks

    def compute(self, ctx, args, run):
        steps = self.resolve(ctx, args, run.record.plugin)
        run.args({"tasks": {k: v.task_name for k, v in steps.items()}})
        failures = []

        def call(stage, **upstream):
            step = steps[stage]
            result = ctx.run_task(
                step.task_name, args={**step.args, "force": bool(step.force), "upstream": upstream}
            )
            return result.get("reused_from") or {key: result[key] for key in ("task_name", "task_id")}

        data = call("etl")
        model = call("train", dataset=data)
        prediction = call("predict", dataset=data, model=model)

        def branch(stage, **inputs):
            ctx.check_cancelled()
            try:
                return call(stage, **inputs)
            except Exception as exc:  # noqa: BLE001 - Preserve arbitrary plugin failures in the group below.
                ctx.check_cancelled()
                exc.add_note(f"Stage {stage}")
                failures.append(exc)
                return None

        branch("evaluate", prediction=prediction, dataset=data)
        selection = branch("selection", prediction=prediction, dataset=data)
        if selection:
            branch("backtest", selection=selection, dataset=data)
        if failures:
            raise ExceptionGroup("Research stages failed", failures)
