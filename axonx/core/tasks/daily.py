from ..result import lock
from .base import BaseTask


class DailyTask(BaseTask):
    def compute(self, ctx, args, run):
        run.record.instance = ctx.inputs["instance"]
        day = self.trading_day(args, run)
        run.record.day = str(day)
        run.resources.enter_context(lock(run.workspace, "daily", ctx.inputs["instance"], self.stage, day))
        self.execute_day(ctx, args, day, run)
