"""A single lifecycle for research, calculations and daily tasks."""

import asyncio
from abc import ABC, abstractmethod
from contextlib import ExitStack
from datetime import UTC, datetime

from finance_mcp.core.files import atomic
from reme_app import BaseTask as FrameworkTask
from reme_app import Request

from ..result import LocalResults
from ..result.storage import lock, task_dir
from ..schema import TaskRecord, TaskReport


class Run:
    def __init__(self, ctx, stage):
        self.resources = ExitStack()
        self.ctx = ctx
        self.workspace = ctx.paths.workspace
        self.directory = ctx.task_dir
        if self.directory != task_dir(self.workspace, ctx.task_name, ctx.task_id):
            raise ValueError("Invalid execution directory")
        self.data = self.directory / "data"
        binding = ctx.inputs["tasks"][ctx.task_name]
        now = datetime.now(UTC)
        self.record = TaskRecord(
            task_name=ctx.task_name,
            task_id=ctx.task_id,
            plugin=binding["source"],
            stage=stage,
            implementation=binding["implementation"],
            parent_task_id=ctx.parent_task_id,
            started=now,
            updated=now,
            schedule_name=ctx.schedule_name,
            trigger="scheduled" if ctx.schedule_name else "manual",
        )
        with lock(self.workspace, "run", ctx.task_name, ctx.task_id):
            if (self.directory / "run.json").exists():
                raise ValueError("Task ID already used")
            self.save()

    def save(self):
        self.record.updated = datetime.now(UTC)
        atomic(self.directory / "run.json", self.record.model_dump(mode="json", exclude_none=True))

    def args(self, values):
        atomic(self.directory / "args.json", values)
        self.save()

    def report(self, report: TaskReport | None = None, **progress):
        self.ctx.check_cancelled()
        if report is not None:
            atomic(self.directory / "report.json", report.model_dump(mode="json", exclude_none=True))
        self.record.progress = progress
        self.save()
        self.ctx.report(stage=self.record.stage, summary=progress)

    def publish(self, result):
        self.ctx.check_cancelled()
        if result.directory != self.directory:
            raise ValueError("Publication owner mismatch")
        return LocalResults(self.workspace).commit(result, self.ctx.check_cancelled)


class BaseTask(FrameworkTask, ABC):
    input_model = Request
    direct = True
    stage: str
    dependencies: tuple[str, ...] = ()

    @classmethod
    def inputs(cls, config, paths):
        return {}

    def execute(self, ctx):
        run = Run(ctx, self.stage)
        with run.resources:
            return self._execute(ctx, run)

    def _execute(self, ctx, run):
        try:
            ctx.check_cancelled()
            self.compute(ctx, ctx.request, run)
            if run.record.status == "running":
                ctx.check_cancelled()
                run.record.status = "succeeded"
        except (Exception, asyncio.CancelledError) as exc:
            run.record.status = "cancelled" if isinstance(exc, asyncio.CancelledError) else "failed"
            run.record.error = type(exc).__name__ + ": " + str(exc)[:512]
            raise
        finally:
            run.record.finished = datetime.now(UTC)
            run.save()
        return run.record.model_dump(mode="json", exclude_none=True, exclude={"files", "snapshot"})

    @abstractmethod
    def compute(self, ctx, args, run):
        """Resolve the inputs and produce this invocation's result."""
