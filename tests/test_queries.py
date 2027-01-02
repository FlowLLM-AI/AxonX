import asyncio
import errno
from unittest.mock import Mock

import polars as pl
import pytest
from fastapi.testclient import TestClient
from finance_mcp.core.files import atomic
from reme_app.components.daemon_client import LocalDaemonClient
from reme_app.services.http import HttpService

from axonx import AxonXApp, Publication, __version__
from axonx.core.result import LocalResults, storage
from axonx.core.result.storage import task_dir
from axonx.plugins.studio.components.studio_reader import LocalStudioReader
from axonx.plugins.studio.schema import StudioDataRequest


@pytest.mark.parametrize("managed", [False, True])
def test_studio_uses_service_token(tmp_path, monkeypatch, managed):
    monkeypatch.setenv("APPLICATION_TOKEN", "wrong-token")
    monkeypatch.setenv("AXONX_TOKEN", "shared-token")
    daemon = LocalDaemonClient(settings={"port": 1, "token": "test-daemon"}) if managed else None
    if daemon:
        asyncio.run(daemon.start())
    jobs = {"manage_task": {"expose": True}} if managed else {}
    app = AxonXApp(workspace={"root": str(tmp_path)}, daemon_client=daemon, jobs=jobs)
    assert app.plugin_group() == "axonx.plugins"
    assert app.config.plugins == ["studio", "a158"]
    assert "machine_status" not in app.config.jobs
    assert app.config.service.port == 8081
    assert app.config.service.token_env == "AXONX_TOKEN"
    routes = app.runtime_plan.explain()
    assert routes["web"] == routes["http"]
    builtin_jobs = {"version", "help", "health_check"}
    queries = {"list_task_runs", "list_schedules", "list_studio_options", "get_studio_data", "list_accounts"}
    assert (
        set(routes["web"])
        == set(routes["mcp"])
        == builtin_jobs | queries | ({"manage_task"} if managed else set())
    )
    assert set(app.registry.backends("task")) == {
        "a158_research",
        "a158_etl",
        "a158_train",
        "a158_predict",
        "a158_evaluate",
        "a158_selection",
        "a158_backtest",
    }
    bearer = {"Authorization": "Bearer shared-token"}
    auth = ("studio", "shared-token")
    with TestClient(HttpService(app).api) as client:
        assert client.get("/").status_code == 401
        options = "/jobs/list_studio_options"
        for name in builtin_jobs | queries:
            assert client.post(f"/jobs/{name}").status_code == 401
        wrong = {"Authorization": "Bearer wrong-token"}
        assert client.post(options, headers=wrong).status_code == 401
        for headers in ({"headers": bearer}, {"auth": auth}):
            assert client.post("/jobs/version", **headers).json()["answer"] == __version__
            for name in builtin_jobs:
                assert client.post(f"/jobs/{name}", **headers).json()["success"]
            for name in ("list_studio_options", "list_task_runs", "list_schedules"):
                assert client.post(f"/jobs/{name}", json={}, **headers).json()["answer"] == []
            invalid = {"view": "online", "version": "../secret", "choice_id": "0" * 32}
            assert client.post("/jobs/get_studio_data", json=invalid, **headers).status_code == 422
            status = client.post("/jobs/manage_task", json={"action": "bad"}, **headers).status_code
            assert status == (422 if managed else 404)
            assert client.post("/jobs/manage_service", json={}, **headers).status_code == 404
        assert client.get("/", auth=auth).status_code == 200
        assert client.get("/research/1", headers={"Accept": "text/html"}, auth=auth).status_code == 200
        body = b"{}".ljust(1024 * 1024)
        assert client.post(options, content=body, auth=auth).status_code == 200
        assert client.post(options, content=body + b" ", auth=auth).status_code == 413
        assert client.post(options, json={"bad": True}, auth=auth).status_code == 422
        assert not (tmp_path / "tasks").exists()
    if daemon:
        asyncio.run(daemon.close())


def test_studio_query_schemas(tmp_path):
    async def schemas():
        async with AxonXApp(workspace={"root": str(tmp_path)}) as app:
            jobs = (await app.call("help")).answer
            return {j["name"]: (await app.call("help", name=j["name"])).answer for j in jobs}

    jobs = asyncio.run(schemas())
    for name in ("list_schedules", "list_studio_options", "list_task_runs", "get_studio_data"):
        assert jobs[name]["description"]
        assert jobs[name]["parameters"]["additionalProperties"] is False
    for name in ("list_schedules", "list_studio_options"):
        assert not jobs[name]["parameters"].get("properties")
    runs = jobs["list_task_runs"]["parameters"]["properties"]
    assert runs["include_reports"]["default"] is False
    query = jobs["get_studio_data"]["parameters"]
    assert set(query["required"]) == {"view", "task_name", "task_id", "choice_id"}
    assert query["properties"]["view"]["enum"] == ["backtest", "online", "comparison"]
    assert "group" in runs and "search" in runs and "period" in query["properties"]


def test_shared_reads_retry_only_stale_handles(tmp_path, monkeypatch):
    path = tmp_path / "metadata.json"
    atomic(path, {"ok": True})
    calls = Mock(side_effect=[OSError(errno.ESTALE, "stale"), path.open("rb")])
    monkeypatch.setattr(storage, "open", calls, raising=False)
    monkeypatch.setattr(storage.time, "sleep", lambda _: None)
    assert storage.record(path) == {"ok": True}
    assert calls.call_count == 2
    calls.reset_mock()
    calls.side_effect = OSError(errno.EIO, "failed")
    with pytest.raises(OSError, match="failed"):
        storage.record(path)
    assert calls.call_count == 1
    calls.reset_mock()
    calls.side_effect = OSError(errno.ESTALE, "stale")
    with pytest.raises(OSError, match="stale"):
        storage.record(path)
    assert calls.call_count == 3


from axonx.core.result.metrics import metrics
from axonx.core.schema import ModelManifest, TaskReport
from axonx.plugins.studio.schema import AccountsRequest


def test_uncommitted_results_are_hidden(tmp_path):
    folder = task_dir(tmp_path, "sample", "run1")
    folder.mkdir(parents=True)
    atomic(folder / "run.json", {})
    pub = Publication(folder, "example", "backtest", "1445", "20240201")
    pub.choice({"top": 5})
    store = LocalResults(tmp_path)
    with pytest.raises(ValueError):
        store.commit(pub, lambda: None)
    assert not store.catalog()


def test_damaged_sibling_does_not_hide_other_publications(tmp_path):
    from axonx.core.result.local import committed
    from axonx.core.result.query import accounts

    folder = task_dir(tmp_path, "sample", "run1")
    folder.mkdir(parents=True)
    atomic(folder / "run.json", {})
    store = LocalResults(tmp_path)
    empty = pl.DataFrame(schema={"trade_date": pl.String, "ts_code": pl.String})
    for key in ("bad", "good"):
        pub = Publication(folder, "example", "backtest", "1445", "20240201", key=key)
        token = pub.choice({"top": 10})
        pub.account(
            token, [{"trade_date": "20240201", "net_value": 1.0}], {"positions": empty, "orders": empty}
        )
        store.commit(pub, lambda: None)
    atomic(folder / "results/bad/manifest.json", {})
    with pytest.raises(ValueError, match="Manifest checksum"):
        committed(folder, verify=True)
    assert len(store.catalog()) == len(accounts(tmp_path, AccountsRequest())) == 1
    query = StudioDataRequest(task_name="sample", task_id="run1", view="backtest", choice_id=token)
    assert store.detail(query)["day"] == "20240201"


def test_large_catalog_and_page(tmp_path):
    folder = task_dir(tmp_path, "sample", "run1")
    folder.mkdir(parents=True)
    atomic(folder / "run.json", {})
    pub = Publication(folder, "example", "backtest", "1445", "20240201")
    day = "20240201"
    empty = pl.DataFrame(schema={"trade_date": pl.String, "ts_code": pl.String})
    for i in range(2400):
        token = pub.choice({"top": i + 1, "pool": "ABC"})
        pub.account(
            token, [{"trade_date": day, "net_value": 1 + i / 1e5}], {"positions": empty, "orders": empty}
        )
    store = LocalResults(tmp_path)
    store.commit(pub, lambda: None)
    reader = LocalStudioReader(settings={})
    reader._stores = (store,)
    result = reader.accounts(AccountsRequest(offset=10, limit=3))
    assert result["total"] == 2400
    assert [i["choice"]["top"] for i in result["items"]] == [2390, 2389, 2388]
    assert not reader.accounts(AccountsRequest(filters={"top": 2401}))["items"]
    query = StudioDataRequest(task_name="sample", task_id="run1", view="backtest", choice_id=token)
    assert store.detail(query)["orders"] == []
    (pub.path / "orders.parquet").write_bytes(b"broken")
    with pytest.raises(ValueError):
        store.detail(query)


def test_metrics_use_previous_equity():
    days = [{"trade_date": "20240101", "net_value": 2.2}, {"trade_date": "20240102", "net_value": 1.98}]
    stats = metrics(days, 2, {"mean": {"20240101": 0}})
    assert stats["gain"] == pytest.approx(-0.01)
    assert stats["drawdown"] == pytest.approx(-0.1)
    assert stats["ir_mean"] is None and stats["coverage_mean"] == 1


def test_model_identity_and_bounds():
    models = [
        {"active_from": 20200101 + i * 10000, "files": {f"data/{i}/seed-{j}": "f" * 64 for j in range(8)}}
        for i in range(10)
    ]
    manifest = ModelManifest(models=models)
    assert len(manifest.models) == 10
    assert manifest.active(20210101) == manifest.models[1]
    subset = ModelManifest(models=[models[1]])
    assert subset.version(subset.models[0]) == manifest.version(manifest.models[1])
    with pytest.raises(ValueError):
        manifest.active(20191231)
    with pytest.raises(ValueError):
        ModelManifest(models=models[::-1])
    with pytest.raises(ValueError):
        TaskReport(metrics=[{"type": "metric", "key": "loss", "label": "Loss", "value": 1}] * 2)
