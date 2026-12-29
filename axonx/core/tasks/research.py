"""Run offline stages in order. Only the stages acquire the batch lock."""

from reme_app import BaseTask


class ResearchTask(BaseTask):
    direct = True
    stages: tuple[str, ...]

    def execute(self, ctx):
        args = ctx.request.model_dump(mode="json")
        return [ctx.run_task(name, args=args) for name in self.stages]
