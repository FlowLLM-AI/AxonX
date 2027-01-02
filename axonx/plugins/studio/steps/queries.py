"""Run blocking reader calls outside the event loop."""

import asyncio

from reme_app import BaseStep, JobContext, Ref, register

from ..components.studio_reader import BaseStudioReader
from ..schema import AccountsRequest, StudioDataRequest, TaskRunsRequest


class StudioStep(BaseStep):
    reader = Ref(BaseStudioReader)


@register("list_task_runs_step")
class ListTaskRunsStep(StudioStep):
    input_model = TaskRunsRequest

    async def execute(self, ctx: JobContext[TaskRunsRequest]):
        return await asyncio.to_thread(self.reader.task_runs, ctx.request)


@register("list_studio_options_step")
class ListStudioOptionsStep(StudioStep):
    async def execute(self, ctx: JobContext):
        return await asyncio.to_thread(self.reader.catalog)


@register("get_studio_data_step")
class GetStudioDataStep(StudioStep):
    input_model = StudioDataRequest

    async def execute(self, ctx: JobContext[StudioDataRequest]):
        return await asyncio.to_thread(self.reader.detail, ctx.request)


@register("list_accounts_step")
class ListAccountsStep(StudioStep):
    input_model = AccountsRequest

    async def execute(self, ctx: JobContext[AccountsRequest]):
        return await asyncio.to_thread(self.reader.accounts, ctx.request)
