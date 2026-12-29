import asyncio
import errno
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import polars as pl
import pytest
from fastapi.testclient import TestClient
from finance_mcp.core.files import atomic
from reme_app import FlowError, register
from reme_app.components.daemon_client import LocalDaemonClient
from reme_app.services.http import HttpService

from axonx import AxonXApp, Publication, __version__
from axonx.core.result import LocalResults, storage
from axonx.core.result.storage import task_dir
from axonx.core.schema import Manifest, TaskRecord
from axonx.core.tasks import BaseTask
from axonx.plugins.studio.components.studio_reader import LocalStudioReader
from axonx.plugins.studio.schema import StudioDataRequest, TaskRunsRequest


def test_compare_union(tmp_path):
    rows = pl.DataFrame(
        {
            "pool": ["all"] * 4,
            "ema": [40] * 4,
            "ts_code": list("ABCD"),
            "rank": [1, 2, 3, None],
            "rank_confirmed": [1, 3, None, 2],
            "pred": [1.0, 0.8, 0.2, None],
            "pred_confirmed": [0.9, 0.3, None, 0.7],
            "score": [1.0, 0.8, 0.2, None],
            "score_confirmed": [0.9, 0.3, None, 0.7],
        }
    )
    store = LocalResults(tmp_path)

    def publish(view):
        return Publication(task_dir(tmp_path, view, "id"), "example", view, "batch", "1445", "20260105")

    live = publish("online").rankings(
        rows.head(3).drop("rank_confirmed", "score_confirmed", "pred_confirmed"),
        dimensions=("pool", "ema"),
        tops=[2],
        summary={},
        model_version="model",
    )
    store.commit(live.seal())
    pub = publish("comparison").rankings(
        rows,
        dimensions=("pool", "ema"),
        tops=[2],
        summary={"replay": True, "online_version": live.version},
        model_version="model",
    )
    entry = pub.seal()
    with pytest.raises(ValueError, match="Unmatched live"):
        store.commit({**entry, "model_version": "another"})
    store.commit(entry)
    q = StudioDataRequest(view="comparison", version=pub.version, choice_id=entry["choices"][0]["id"])
    result = store.detail(q)
    with pytest.raises(FlowError):
        store.detail(q.model_copy(update={"view": "online"}))
    with pytest.raises(FlowError):
        store.detail(q.model_copy(update={"choice_id": live.choices[0]["id"]}))
    assert [r["ts_code"] for r in result["rows"]] == ["A", "B", "D"]


def write_account(folder):
    atomic(folder / "daily.json", [{"trade_date": "20260105", "net_value": 1.0}])
    empty = pl.DataFrame(schema={"trade_date": pl.String, "ts_code": pl.String})
    for name in ("positions", "orders"):
        empty.write_parquet(folder / f"{name}.parquet")


def test_group(tmp_path, monkeypatch):
    store = LocalResults(tmp_path)

    def publish(slot):
        pub = Publication(task_dir(tmp_path, "model", slot), "example", "backtest", "model", slot, "20260105")
        folder = pub.portfolio("all", None, 5, holding_days=2)
        folder.mkdir(parents=True)
        with pytest.raises(ValueError, match="Incomplete account"):
            pub.seal()
        write_account(folder)
        return pub.prepare(slots=["1400", "1445"]).seal()

    first = publish("1400")
    store.commit(first)
    assert not store.catalog()
    last = publish("1445")
    with pytest.raises(ValueError, match="Conflicting"):
        store.commit({**last, "slots": ["1445"]})
    assert not store.catalog()

    def interrupt(path, value):
        if path.name == "commit.json":
            raise OSError("interrupted")
        atomic(path, value)

    with monkeypatch.context() as patch:
        patch.setattr("axonx.core.result.local.atomic", interrupt)
        with pytest.raises(OSError, match="interrupted"):
            store.commit(last)
    assert not store.catalog()
    history = next((tmp_path / "tasks/model/1400/results").glob("*/*/daily.json"))
    payload = history.read_bytes()
    history.unlink()
    with pytest.raises(ValueError, match="Incomplete account"):
        store.resume("model", last)
    assert not store.catalog()
    atomic(history, payload)
    assert store.resume("model", first) == first
    store.commit(last)
    assert len(store.catalog()) == 2
    assert len(list(tmp_path.glob("tasks/*/*/commit.json"))) == 1
    assert not (tmp_path / "tasks/.index").exists()
    assert [f["key"] for f in store.catalog()[0]["filters"]] == ["pool", "top", "holding_days"]


def test_minimal_task_and_errors(tmp_path):
    @register("custom")
    class Example(BaseTask):
        def compute(self, ctx, args, run):
            run.report(
                "custom",
                samples=10,
                blocks=[
                    {"type": "metric", "key": "accuracy", "label": "准确率", "value": 0.8},
                    {"type": "html", "key": "raw", "label": "<script>"},
                    {"type": "line", "key": "bad", "label": "Unaligned", "x": [1], "y": [0, 1]},
                ],
            )
            if args:
                raise ValueError("Private information")

    ctx = SimpleNamespace(
        paths=SimpleNamespace(workspace=tmp_path), check_cancelled=lambda: None, report=lambda **kw: None
    )
    ctx.task_name = "custom"
    ctx.schedule_name = None
    ctx.parent_task_id = None
    ctx.task_id = "success"
    ctx.task_dir = task_dir(tmp_path, ctx.task_name, ctx.task_id)
    ctx.request = False
    result = Example().execute(ctx)
    assert result["status"] == "succeeded" and "strategy" not in result
    with pytest.raises(ValueError):
        ctx.task_id = "failure"
        ctx.task_dir = task_dir(tmp_path, ctx.task_name, ctx.task_id)
        ctx.request = True
        Example().execute(ctx)
    store = LocalResults(tmp_path)

    async def reports():
        async with AxonXApp(workspace={"root": str(tmp_path)}) as app:
            return (await app.call("list_task_runs", include_reports=True)).answer

    failed, done = asyncio.run(reports())
    assert failed["error"] == "ValueError" and failed["status"] == "failed"
    assert done["reports"][0]["omitted"] == 2
    assert done["reports"][0]["blocks"][0]["value"] == 0.8
    assert not store.catalog()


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
    queries = {"list_task_runs", "list_schedules", "list_studio_options", "get_studio_data"}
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
        "a158_portfolio",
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
    assert set(query["required"]) == {"view", "version", "choice_id"}
    assert query["properties"]["view"]["enum"] == ["backtest", "online", "comparison"]
    assert all(spec["description"] for spec in [*runs.values(), *query["properties"].values()])


def read_also(*roots):
    return {"studio_reader": {"default": {"settings": {"additional_workspaces": list(roots)}}}}


@pytest.fixture
def studio(monkeypatch):
    monkeypatch.setenv("AXONX_TOKEN", "test-token")

    def client(app):
        return TestClient(HttpService(app).api, headers={"Authorization": "Bearer test-token"})

    return client


def runs(client, **params):
    response = client.post("/jobs/list_task_runs", json=params)
    assert response.status_code == 200, response.text
    return response.json()["answer"]


def test_shared_runs_and_local_schedules(tmp_path, studio):
    for root, name, trigger, day in (
        ("offline", "train", "manual", 1),
        ("online", "predict", "scheduled", 2),
    ):
        record = {
            "task_name": name,
            "task_id": f"run{day}",
            "trigger": trigger,
            "status": "succeeded",
            "updated": f"2026-01-0{day}T06:00:00Z",
            "reports": [{"stage": name, "summary": {"samples": 20}}],
        }
        if trigger == "scheduled":
            record["schedule_name"] = "app.intraday"
        atomic(task_dir(tmp_path / root, name, record["task_id"]) / "metadata.json", record)

    for root in ("online", "offline"):
        app = AxonXApp(
            workspace={"root": str(tmp_path / root)},
            components=read_also("../online" if root == "offline" else "../offline"),
            schedules={"intraday": {"job": "version", "interval_seconds": 3600}} if root == "online" else {},
        )
        with studio(app) as client:
            assert client.post("/jobs/list_task_runs", json={"slot": "2460"}).status_code == 422
            summaries = runs(client)
            assert [row["task_id"] for row in summaries] == ["run2", "run1"]
            assert all("reports" not in row for row in summaries)
            assert runs(client, offset=1, limit=1) == runs(client, trigger="manual") == summaries[1:]
            assert runs(client, trigger="scheduled", schedule_name="app.intraday") == summaries[:1]
            assert runs(client, trigger="manual", schedule_name="app.intraday") == []
            (detail,) = runs(client, task_id="run2", include_reports=True)
            assert detail["reports"][0]["summary"] == {"samples": 20}
            assert runs(client, task_id="run2", include_reports=False) == summaries[:1]
            timers = client.post("/jobs/list_schedules", json={}).json()["answer"]
            assert [(t["name"], t["full_name"]) for t in timers] == (
                [("intraday", "app.intraday")] if root == "online" else []
            )


def test_rank_without_pool_or_ema(tmp_path, studio):
    online = tmp_path / "online"
    store = LocalResults(online)
    pub = Publication(task_dir(online, "minimal", "day1"), "example", "online", "simple", "1400", "20260105")
    scores = pl.DataFrame(
        {"rank": [1], "score": [0.1], "pred": [0.1], "ts_code": ["ABC"], "internal_data": ["private"]}
    )
    for change in ({"ts_code": ""}, {"rank": None}, {"rank": 1.5}):
        bad = scores.with_columns(**{k: pl.lit(v) for k, v in change.items()})
        with pytest.raises(ValueError):
            pub.rankings(bad, tops=[1], summary={}, model_version="demo")
    pub.rankings(scores, tops=[1], summary={"internal": "private"}, model_version="demo")
    entry = store.commit(pub.seal())
    assert [f["key"] for f in entry["filters"]] == ["top"]
    selection = StudioDataRequest(view="online", version=pub.version, choice_id=pub.choices[0]["id"])
    result = store.detail(selection)
    assert result["rows"][0]["ts_code"] == "ABC" and "private" not in str(result)

    workspace = {"root": str(tmp_path / "offline")}
    query = selection.model_dump(exclude_none=True)
    for config in ({"plugins": ["studio"]}, {"config": "studio"}):
        isolated = AxonXApp(workspace=workspace, **config)
        assert not isolated.registry.backends("task")
        assert not isolated.config.schedules
        with studio(isolated) as client:
            assert client.post("/jobs/list_studio_options", json={}).json()["answer"] == []
            assert client.post("/jobs/get_studio_data", json=query).status_code == 404
    app = AxonXApp(workspace=workspace, config="studio", components=read_also("../online"))
    with studio(app) as client:
        assert client.post("/jobs/list_studio_options", json={}).json()["answer"] == [entry]
        path = "/jobs/get_studio_data"
        future = task_dir(online, "minimal", "new") / "commit.json"
        atomic(future, [{"protocol_version": 2, "private": "hidden"}])
        options = client.post("/jobs/list_studio_options", json={}).json()["answer"]
        assert options == [entry, {"protocol_version": 2}]
        assert client.post(path, json=query).json()["answer"] == result
        for change in (
            {"view": "backtest"},
            {"view": "comparison"},
            {"day": "20260106"},
            {"version": "0" * 32},
        ):
            assert client.post(path, json={**query, **change}).status_code == 404
        assert client.post(path, json={**query, "view": "unknown"}).status_code == 422
        query.pop("view")
        assert client.post(path, json=query).status_code == 422
        assert not (tmp_path / "offline" / "tasks").exists()


@pytest.mark.parametrize("language", ["en", "zh"])
def test_documented_protocol_examples(language):
    docs = (Path(__file__).parents[1] / "docs" / language / "task-protocol.md").read_text(encoding="utf-8")
    examples = re.findall(r"```json\n(.*?)\n```", docs, re.DOTALL)
    assert examples
    for raw in examples:
        sample = json.loads(raw)
        if isinstance(sample, list):
            for entry in sample:
                Manifest.model_validate(entry)
        else:
            TaskRecord.model_validate(sample)


def test_shared_publishers_preserve_each_others_results(tmp_path):
    def publish(machine):
        store = LocalResults(tmp_path)
        pub = Publication(
            task_dir(tmp_path, "sample", machine), "example", "online", machine, "1445", "20260105"
        )
        data = pl.DataFrame({"rank": [1], "score": [0.5], "pred": [0.5], "ts_code": ["AAA"]})
        pub.rankings(data, tops=[1], summary={}, model_version=machine)
        return store.commit(pub.seal())["version"]

    with ThreadPoolExecutor(max_workers=4) as workers:
        versions = set(workers.map(publish, ["alpha", "beta", "gamma", "delta"]))
    assert len(versions) == 4
    assert versions == {entry["version"] for entry in LocalResults(tmp_path).catalog()}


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


def test_only_expand_requested_reports(tmp_path, monkeypatch):
    for i in range(8):
        row = {
            "task_name": "train",
            "task_id": f"run{i}",
            "updated": "2026-01-01T00:00:00Z",
            "status": "succeeded",
            "reports": [{"stage": "train", "summary": {"rows": i}, "blocks": [{"type": "unknown"}]}],
        }
        atomic(task_dir(tmp_path, "train", row["task_id"]) / "metadata.json", row)
    atomic(
        task_dir(tmp_path, "train", "naive") / "metadata.json",
        {
            **row,
            "task_id": "naive",
            "updated": "2026-01-01T03:00:00",
        },
    )
    reader = LocalStudioReader()
    reader._stores = (LocalResults(tmp_path),)
    validate = Mock(wraps=TaskRecord.model_validate_json)
    monkeypatch.setattr(TaskRecord, "model_validate_json", validate)
    page = reader.task_runs(TaskRunsRequest(offset=2, limit=2))
    assert [r["task_id"] for r in page] == ["run5", "run4"]
    validate.assert_not_called()
    with_reports = reader.task_runs(TaskRunsRequest(offset=2, limit=2, include_reports=True))
    assert [r["reports"][0]["summary"]["rows"] for r in with_reports] == [5, 4]
    assert with_reports[0]["reports"][0]["omitted"] == 1
    assert validate.call_count == 2


def test_replaced_backtest_version_can_still_be_queried(tmp_path):
    store = LocalResults(tmp_path)

    def publish(name, top):
        draft = Publication(
            task_dir(tmp_path, "test", name), "example", "backtest", "demo", "1500", "20260105"
        )
        write_account(draft.portfolio("all", None, top))
        return store.commit(draft.prepare().seal())

    first = publish("first", 5)
    query = StudioDataRequest(view="backtest", version=first["version"], choice_id=first["choices"][0]["id"])
    original = store.detail(query)
    latest = publish("next", 10)
    assert store.catalog() == [latest]
    assert store.detail(query) == original
    with pytest.raises(FlowError):
        store.detail(query.model_copy(update={"choice_id": latest["choices"][0]["id"]}))


def test_task_short_names_and_schedule_owners_keep_records_separate(tmp_path, studio):
    @register("forecast")
    class Forecast(BaseTask):
        def compute(self, ctx, args, run):
            run.report("forecast")

    for source in ("first", "second"):
        name = f"{source}_forecast"
        ctx = SimpleNamespace(
            task_id="run",
            parent_task_id=None,
            task_name=name,
            schedule_name=f"{source}.daily",
            task_dir=tmp_path / "tasks" / name / "run",
            request=None,
            paths=SimpleNamespace(workspace=tmp_path),
            check_cancelled=lambda: None,
            report=lambda **kw: None,
        )
        row = Forecast().execute(ctx)
        assert row["task_name"] == name
        assert row["schedule_name"] == f"{source}.daily"
        assert (ctx.task_dir / "metadata.json").exists()
    # A stale copy with a different recorded identity must not appear as a third run.
    atomic(task_dir(tmp_path, "first_forecast", "other") / "metadata.json", row)
    app = AxonXApp(workspace={"root": str(tmp_path)})
    with studio(app) as client:
        assert len(runs(client)) == 2
        assert runs(client, task_name="second_forecast") == [row]
        assert runs(client, schedule_name="second.daily") == [row]
        assert runs(client, task_name="forecast") == []
        for bad in ("second.forecast", ".forecast", "first..forecast", "../forecast", "first/forecast"):
            assert client.post("/jobs/list_task_runs", json={"task_name": bad}).status_code == 422
            with pytest.raises(ValueError):
                task_dir(tmp_path, bad, "other")
