"""One execution contract for offline research and intraday model tasks."""

import asyncio
import re
from abc import ABC, abstractmethod

from finance_mcp.utils.files import lock_directory
from flowllm import BaseTask, Request
from pydantic import Field

from .results import Publication


class TaskInput(Request):
    batch: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,48}$")
    slot: str = Field(default="1500", pattern=r"^(?:[01][0-9]|2[0-3])[0-5][0-9]$")


class Task(BaseTask, ABC):
    """Implement compute. Each strategy owns its workspace and result namespace."""

    input_model = TaskInput
    strategy: str
    direct = True
    retryable = True

    async def run(self, ctx, args):
        return await asyncio.to_thread(self._execute, ctx, args)

    def _execute(self, ctx, args):
        if not re.fullmatch(r"[a-z][a-z0-9_]*", self.strategy):
            raise ValueError("Use a lowercase strategy identifier")
        folder = ctx.paths.workspace / "research" / self.strategy / args.batch / args.slot
        with lock_directory(folder):
            ctx.check_cancelled()
            return self.compute(ctx, args, folder)

    @abstractmethod
    def compute(self, ctx, args, folder):
        """Compute one task under the batch and signal-time lock."""

    def publication(self, ctx, args, view, day):
        return Publication(ctx.paths.workspace, self.strategy, view, args.batch, args.slot, day)
