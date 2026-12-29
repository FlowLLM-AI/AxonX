"""One execution owns its run directory. Results are invisible until committed."""

import asyncio
from abc import ABC, abstractmethod
from contextlib import nullcontext
from datetime import UTC, datetime

from finance_mcp.core.files import atomic
from reme_app import BaseTask as FrameworkTask
from reme_app import Request

from ..result import LocalResults, Publication
from ..result.storage import reference, task_dir
from ..schema import Progress, TaskRecord

OFFLINE = ("etl", "train", "predict", "portfolio", "backtest")


class Run:
    def __init__(self, ctx, dimensions):
        self.ctx = ctx
        self.workspace = ctx.paths.workspace
        schedule = ctx.schedule_name
        self.record = TaskRecord(
            trigger="scheduled" if schedule else "manual",
            schedule_name=schedule,
            task_name=ctx.task_name,
            task_id=ctx.task_id,
            parent_task_id=ctx.parent_task_id,
            status="running",
            updated=datetime.now(UTC),
            **dimensions,
        )
        expected = task_dir(self.workspace, ctx.task_name, ctx.task_id)
        self.directory = ctx.task_dir
        if self.directory != expected:
            raise ValueError("Task registration and execution directory disagree")
        self.artifacts = self.directory / "artifacts"
        self.artifacts.mkdir(parents=True, exist_ok=False)

    def save(self):
        self.record.updated = datetime.now(UTC)
        atomic(self.directory / "metadata.json", self.record.model_dump(mode="json", exclude_none=True))

    def report(self, stage, *, blocks=(), **summary):
        self.ctx.check_cancelled()
        progress = Progress(stage=stage, summary=summary, blocks=blocks)
        self.record.stage = progress.stage
        self.record.reports.append(progress)
        self.save()
        self.ctx.report(stage=stage, summary=progress.summary)

    def reuse(self, stage, directory, version=None):
        atomic(self.directory / "source.json", reference(directory))
        self.record.reused_from = directory.name
        self.report(stage, reused=True)
        return {"version": version}

    def finish(self, result, views):
        self.ctx.check_cancelled()
        if isinstance(result, Publication):
            if result.path.parent.parent != self.directory or (
                views is not None and result.entry["view"] not in views
            ):
                raise ValueError("Unexpected view for task")
            entry = result.seal()
            self.ctx.check_cancelled()
            result = LocalResults(self.workspace).commit(entry)
        self.record.version = result.get("version") if result else None
        self.record.status = "succeeded"


class BaseTask(FrameworkTask, ABC):
    input_model = Request
    direct = True
    stage: str
    views = None

    @classmethod
    def inputs(cls, config, paths) -> dict:
        """Select deployment inputs before the task process starts."""
        return {}

    def dimensions(self, args):
        return {}

    def guard(self, run, args):
        return nullcontext()

    def execute(self, ctx):
        args = ctx.request
        run = Run(ctx, self.dimensions(args))
        run.save()
        try:
            if isinstance(args, Request):
                atomic(run.directory / "input.json", args.model_dump(mode="json"))
            with self.guard(run, args):
                ctx.check_cancelled()
                result = self.compute(ctx, args, run)
                run.finish(result, self.views)
                run.save()
        except (Exception, asyncio.CancelledError) as exc:
            run.record.status = "cancelled" if isinstance(exc, asyncio.CancelledError) else "failed"
            run.record.error = type(exc).__name__
            run.save()
            raise
        return run.record.model_dump(mode="json", exclude={"reports"}, exclude_none=True)

    @abstractmethod
    def compute(self, ctx, args, run):
        """Use run.report for progress and return a private draft or no publication."""
