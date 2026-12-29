import asyncio
import subprocess
import sys

import pytest
from pydantic import ValidationError
from reme_app import RuntimePlan, register
from reme_app.components.daemon_client import BaseDaemonClient

from axonx import AxonXApp
from axonx.core.schedule import market_root
from axonx.core.tasks import BaseTask
from axonx.plugins.daily.components.daily_planner import LocalDailyPlanner
from axonx.plugins.daily.schema import PlannerSettings
from axonx.plugins.daily.steps.clock import DailyClockStep

__all__ = ["CustomClock", "Forecast"]


@register("custom_forecast")
class Forecast(BaseTask):
    stage = "online"

    def compute(self, ctx, args, run):
        return None


@register("custom_clock")
class CustomClock(DailyClockStep):
    """Use the same scheduling rules for an application-defined clock."""


class ScheduledApp(AxonXApp):
    backends = (sys.modules[__name__],)


def clock_config(mode, backend="daily_clock_step"):
    return {
        "plugins": ["daily"],
        "components": {"daily_planner": {"default": {"backend": "local"}}},
        "jobs": {
            "tick": {
                "expose": False,
                "steps": [{"backend": backend, "settings": {"mode": mode}}],
            }
        },
    }


def test_import_leaves_market_data_and_compute_engine_unloaded():
    probe = """
import sys
from axonx import AxonXApp

empty = AxonXApp.plan({"plugins": []})
assert not empty.plugins.loaded and not empty.config.service.web.enabled
assert not any(m.startswith("axonx.plugins.") for m in sys.modules)
studio = AxonXApp.plan({"config": "studio"})
assert list(studio.plugins.loaded) == ["studio"]
assert not {"axonx.plugins.a158", "axonx.plugins.daily"} & sys.modules.keys()
default = AxonXApp.plan({})
assert list(default.plugins.loaded) == ["studio", "a158"]
assert not {"polars", "lightgbm", "finance_mcp.plugins.finance.data.tushare.store"} & sys.modules.keys()
"""
    subprocess.run([sys.executable, "-I", "-c", probe], check=True)


@pytest.mark.parametrize("name", ["weekly report", "x" * 97])
def test_plan_checks_the_final_task_name(name):
    class ResearchApp(AxonXApp):
        @classmethod
        def configure(cls, merged, assembly):
            assembly.registry.add(name, Forecast)

    with pytest.raises(ValueError, match="Invalid task name") as error:
        ResearchApp.plan({"plugins": []})
    assert repr(name) in str(error.value)


def test_clock_validates_only_the_stages_it_uses():
    with pytest.raises(ValueError, match="missing task for stage online"):
        AxonXApp.plan(clock_config("live"), managed=True)
    with pytest.raises(ValueError, match="missing task for stage compare"):
        ScheduledApp.plan(clock_config("close", backend="custom_clock"), managed=True)
    with pytest.raises(ValueError, match="requires a managed service"):
        ScheduledApp.plan(clock_config("live"))


def test_planner_rejects_invalid_windows_and_duplicate_signals():
    model = {"family": "example", "batch": "spring", "slots": ["1030"]}
    with pytest.raises(ValueError, match="close_start"):
        PlannerSettings(close_start="0900", close_end="0700")
    with pytest.raises(ValidationError, match="distinct model batches") as error:
        PlannerSettings(models=[model, model])
    assert error.value.errors()[0]["loc"] == ("models",)
    for slots in (["1030", "1030"], ["1200"]):
        with pytest.raises(ValueError, match="signal time"):
            PlannerSettings(models=[dict(model, slots=slots)])


def test_clock_submits_registered_name_from_stage(tmp_path, monkeypatch):
    args = {"family": "sample", "batch": "one", "slot": "1400", "day": 20261218}
    monkeypatch.setattr(LocalDailyPlanner, "pending", lambda *_: [("online", args)])
    requests = []

    class TestDaemon(BaseDaemonClient):
        async def _send(self, op, **data):
            requests.append((op, data))
            return {"active": [], "submit": "test"}[op]

    async def run():
        async with (
            TestDaemon() as daemon,
            ScheduledApp(
                daemon_client=daemon, workspace={"root": str(tmp_path)}, **clock_config("live")
            ) as app,
        ):
            result = await app.call("tick")
            assert result.success
            assert result.answer is None

    asyncio.run(run())
    assert [op for op, _ in requests] == ["active", "submit"]
    data = requests[1][1]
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

    from reme_app import Request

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
            "owner": "app.signals",
            "args": {"batch": "one", "source": "fixture"},
        }
    ]
    assert planner.pending(None, targets, active, "app.signals") == pending[1:]
    assert planner.pending(None, targets, active, "other.signals") == pending[:1]


def test_market_workspace_resolution_and_recovery(tmp_path, monkeypatch):
    monkeypatch.delenv("AXON_MARKET_ROOT", raising=False)
    monkeypatch.delenv("FINANCE_WORKSPACE", raising=False)
    workspace = {"root": "research", "resource_dir": "raw"}
    default = AxonXApp.plan({"workspace": workspace}, launch=tmp_path)
    assert market_root(default.config, default.paths) == tmp_path / "finance/raw/tushare"

    plan = AxonXApp.plan({"workspace": {**workspace, "market_root": "../archive"}}, launch=tmp_path)
    restored = RuntimePlan.restore(AxonXApp, plan.payload)
    assert market_root(restored.config, restored.paths) == tmp_path / "archive"
    assert restored.snapshot("a158_etl") != default.snapshot("a158_etl")

    before = restored.snapshot("a158_research")
    monkeypatch.setenv("FINANCE_WORKSPACE", str(tmp_path / "published"))
    assert restored.snapshot("a158_research") != before
    assert market_root(restored.config, restored.paths) == tmp_path / "published/raw/tushare"
    monkeypatch.setenv("AXON_MARKET_ROOT", str(tmp_path / "explicit"))
    assert market_root(restored.config, restored.paths) == tmp_path / "explicit"
    monkeypatch.setenv("AXON_MARKET_ROOT", "")
    with pytest.raises(ValueError, match="AXON_MARKET_ROOT"):
        restored.snapshot("a158_research")
    assert (
        AxonXApp.task_inputs(restored.registry.get("task", "a158_train"), restored.config, restored.paths)
        == {}
    )


@pytest.mark.parametrize("value", ["", "  ", "bad\x00path"])
def test_invalid_market_directory_does_not_select_another_archive(value):
    with pytest.raises(ValueError, match="market_root"):
        AxonXApp.plan({"workspace": {"market_root": value}})
