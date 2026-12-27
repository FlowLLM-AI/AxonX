import asyncio
import subprocess
import sys
from unittest.mock import AsyncMock

import pytest
from reme.app.components.daemon_client import DaemonClient

from axonx import Application
from axonx.components.schedule import LocalDailyPlanner
from axonx.task import BaseTask, task

__all__ = ["Forecast"]


@task("custom_forecast")
class Forecast(BaseTask):
    stage = "online"

    def compute(self, ctx, args, run):
        return None


class ScheduledApp(Application):
    backends = (*Application.backends, sys.modules[__name__])


def clock_config(mode):
    return {
        "components": {"daily_planner": {"default": {"backend": "local"}}},
        "jobs": {
            "tick": {
                "expose": False,
                "steps": [{"backend": "daily_clock", "settings": {"mode": mode}}],
            }
        },
    }


def test_import_leaves_market_data_and_compute_engine_unloaded():
    probe = """
import sys
from axonx import Application

assert not {"polars", "finance_mcp.components.tushare.store"} & sys.modules.keys()
"""
    subprocess.run([sys.executable, "-I", "-c", probe], check=True)


def test_clock_validates_only_the_stages_it_uses():
    with pytest.raises(ValueError, match="missing task for stage online"):
        Application.plan(clock_config("live"), managed=True)
    with pytest.raises(ValueError, match="missing task for stage compare"):
        ScheduledApp.plan(clock_config("close"), managed=True)
    with pytest.raises(ValueError, match="requires a managed service"):
        ScheduledApp.plan(clock_config("live"))


def test_clock_submits_registered_name_from_stage(tmp_path, monkeypatch):
    args = {"family": "sample", "batch": "one", "slot": "1400", "day": 20261218}
    monkeypatch.setattr(LocalDailyPlanner, "pending", lambda *_: [("online", args)])
    submit = AsyncMock(side_effect=[[], "test"])

    async def run():
        daemon = DaemonClient({"port": 1})
        monkeypatch.setattr(daemon, "internal", submit)
        await daemon.start()
        try:
            async with ScheduledApp(
                daemon_client=daemon, workspace={"root": str(tmp_path)}, **clock_config("live")
            ) as app:
                result = await app.call("tick")
                assert result.success
                assert result.answer is None
        finally:
            await daemon.close()

    asyncio.run(run())
    assert submit.await_count == 2
    assert submit.await_args_list[0].args == ("active",)
    assert submit.await_args.args == ("submit",)
    data = submit.await_args.kwargs
    assert data["name"] == "custom_forecast"
    assert data["args"] == args
    assert set(data) == {"name", "args", "caller", "origin"}
    assert data["origin"]["job"] == "tick"


def test_clock_reserves_cpu_and_gpu_only_for_current_tick(monkeypatch):
    planner = LocalDailyPlanner(
        settings={"capacity": {"cpu": 2, "gpu": 1}, "resources": {"forecast": {"gpu": 1}}}
    )
    targets = {"online": "forecast"}
    pending = [("online", {"batch": "one"}), ("online", {"batch": "two"})]
    monkeypatch.setattr(planner, "candidates", lambda *_: pending)
    assert planner.pending(None, targets, [{"name": "forecast"}]) == []
    assert planner.pending(None, targets, [{"name": "other"}] * 2) == []
    assert planner.pending(None, targets, []) == pending[:1]
    assert planner.pending(None, targets, [{"name": "other"}]) == pending[:1]


@pytest.mark.parametrize("status", ["starting", "running", "stopping", "unknown"])
def test_resumed_schedule_charges_an_unfinished_task_once(monkeypatch, status):
    from types import SimpleNamespace
    from unittest.mock import Mock

    from reme.app import Request

    class Signal(Request):
        batch: str
        source: str = "fixture"

    planner = LocalDailyPlanner(settings={"capacity": {"cpu": 2}})
    planner.app = SimpleNamespace(registry=Mock())
    planner.app.registry.get.return_value.input_model = Signal
    targets = {"online": "forecast"}
    pending = [("online", {"batch": "one"}), ("online", {"batch": "two"})]
    monkeypatch.setattr(planner, "candidates", lambda *_: pending)
    active = [
        {
            "name": "forecast",
            "status": status,
            "owner": "signals",
            "args": {"batch": "one", "source": "fixture"},
        }
    ]
    assert planner.pending(None, targets, active, "signals") == pending[1:]
    assert planner.pending(None, targets, active, "different") == pending[:1]
