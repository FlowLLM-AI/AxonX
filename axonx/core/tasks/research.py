"""Run offline stages in order. Only the stages acquire the batch lock."""

from reme_app import BaseTask

from ..schedule import market_root


class ResearchTask(BaseTask):
    direct = True
    stages: tuple[str, ...]

    @classmethod
    def inputs(cls, config, paths) -> dict:
        """The first child reads the market snapshot in the parent process."""
        return {"market_root": str(market_root(config, paths))}

    def execute(self, ctx):
        args = ctx.request.model_dump(mode="json")
        return [ctx.run_task(name, args=args) for name in self.stages]
