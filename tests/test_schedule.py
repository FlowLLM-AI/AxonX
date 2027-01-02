import subprocess
import sys

import pytest
from reme_app import RuntimePlan, register

from axonx import AxonXApp
from axonx.core.schedule import market_root
from axonx.core.tasks import BaseTask


@register("custom_forecast")
class Forecast(BaseTask):
    stage = "online"

    def compute(self, ctx, args, run):
        return None


def test_import_leaves_market_data_and_compute_engine_unloaded():
    probe = """
import sys
from axonx import AxonXApp

empty = AxonXApp.plan({"plugins": []})
assert not empty.plugins.loaded and not empty.config.service.web.enabled
assert not any(m.startswith("axonx.plugins.") for m in sys.modules)
studio = AxonXApp.plan({"config": "studio"})
assert list(studio.plugins.loaded) == ["studio"]
assert not {"axonx.plugins.a158"} & sys.modules.keys()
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
            super().configure(merged, assembly)

    with pytest.raises(ValueError, match="Invalid task name") as error:
        ResearchApp.plan({"plugins": []})
    assert repr(name) in str(error.value)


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
        AxonXApp.task_inputs(restored.registry.get("task", "a158_train"), restored.config, restored.paths)[
            "tasks"
        ]
        == restored.config.registrations
    )


@pytest.mark.parametrize("value", ["", "  ", "bad\x00path"])
def test_invalid_market_directory_does_not_select_another_archive(value):
    with pytest.raises(ValueError, match="market_root"):
        AxonXApp.plan({"workspace": {"market_root": value}})


from types import SimpleNamespace

from axonx.core.schedule.clock import ClockSettings
from axonx.core.schedule.planner import BaseDailyPlanner, PlannerSettings


def test_stage_bindings():
    plan = AxonXApp.plan({"plugins": ["a158"]})
    targets = {"train": "a158_train"}
    assert ClockSettings(plugin="a158", tasks=targets).targets(plan.registry) == targets
    for plugin, mapping in [("other", targets), ("a158", {}), ("a158", {"train": "a158_predict"})]:
        with pytest.raises(ValueError):
            ClockSettings(plugin=plugin, tasks=mapping).targets(plan.registry)


@pytest.mark.parametrize("capacity,expected", [(1, 0), (2, 1), (3, 1)])
def test_planner_respects_active_work(capacity, expected):
    plan = AxonXApp.plan({"plugins": ["a158"]})
    active = [{"name": "a158_etl", "args": {"end": "20240102", "force": False, "upstream": {}}}]
    planner = SimpleNamespace(
        settings=PlannerSettings(
            capacity={"cpu": capacity, "gpu": 1}, resources={"a158_etl": {"cpu": 1, "gpu": 0}}
        ),
        app=SimpleNamespace(registry=plan.registry),
        candidates=lambda *_: [("etl", {"end": d}) for d in ("20240102", "20240103", "20240103")],
    )
    assert len(BaseDailyPlanner.pending(planner, None, {"etl": "a158_etl"}, active)) == expected
