import asyncio

from reme.app import BaseStep, Ref

from ...components.studio.base import BaseStudioReader


class StudioStep(BaseStep):
    reader = Ref(BaseStudioReader)

    async def execute(self, ctx):
        return await asyncio.to_thread(self.query, ctx.request)

    def query(self, request):
        raise NotImplementedError
