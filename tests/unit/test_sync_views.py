"""Workflow timing, model isolation through logical invocation names and atomic display-view replacement."""

import asyncio
import os
import shutil
from datetime import timedelta

import polars as pl
import pytest
from pydantic import Field

from axonx.app.components.sync.artifacts import plan_task
from axonx.app.components.sync.local import archive_batches
from axonx.app.components.sync.models import SnapshotChangedError
from axonx.app.components.sync.replica import prepare_group, task_group
from axonx.app.core.application import Application
from axonx.app.workspace.core import Workspace
from axonx.client.files import build_file_archive
from axonx.task.core.base import BaseTask
from axonx.task.models.identity import TaskState
from axonx.task.models.params import BaseInputParams, BaseOutputParams
from axonx.task.runtime.executor import TaskExecutor
from axonx.task.storage.artifacts import artifact_record
from axonx.task.storage.logs import TaskLogReader
from axonx.task.storage.workspace import read_entry, task_directory, task_path, write_task_metadata
from axonx.utils.logging import LoggingConfig, configure_logging

BUDGET = 8_000_000


class Inputs(BaseInputParams):
    pipelines: dict = Field(default_factory=dict)


class BranchInput(BaseInputParams):
    model: dict = Field(default_factory=dict)


class Outputs(BaseOutputParams):
    pipelines: dict


class Branch(BaseTask):
    input_cls = BranchInput

    def build_task_steps(self):
        yield self.publish

    def publish(self):
        model = self.input_params.model.get("task_name", self.input_params.task_name)
        self.logger.info("private publication for {}", model)
        (self.task_dir / "result.txt").write_text(model)

    def build_output_params(self):
        return BaseOutputParams(artifacts={"result": artifact_record(self.task_dir / "result.txt", self.task_dir)})


class Nested(Branch):
    def publish(self):
        super().publish()
        self.run_task("leaf", task_name=self.input_params.task_name + "-window", model=self.input_params.model)


class Workflow(BaseTask):
    input_cls = Inputs
    output_cls = Outputs
    pipelines: dict

    def build_task_steps(self):
        yield self.run

    def run(self):
        self.pipelines = {}
        self.run_task("leaf", task_name="market-input", node_name="leaf")
        for slot, models in self.input_params.pipelines.items():
            self.pipelines[slot] = {}
            for model in models:
                name = model["task_name"]
                self.report_progress(name=f"history:{name}-{slot}", group="history", state="running")
                child = self.run_task(
                    "branch", task_name=f"h-{slot}-{len(self.children)}", node_name=f"{name}-{slot}-branch", model=model
                )
                self.pipelines[slot][name] = {"status": "done", "stages": {"branch": child.child_task_id}}
                self.report_progress(name=f"history:{name}-{slot}", state="done")
        self.logger.info("mixed parent log: axon-v1 and axon2-0945")

    def build_output_params(self):
        return Outputs(pipelines=self.pipelines)


@pytest.fixture
def workflow(tmp_path):
    configure_logging(LoggingConfig(log_dir=tmp_path / "logs", log_to_console=False))
    source = tmp_path / "source"
    task = Workflow(
        {
            "task_name": "combined",
            "pipelines": {
                "0945": [{"task_name": "axon2-0945"}],
                "1445": [{"task_name": "axon-v1"}],
            },
        },
        workspace_path=source,
        reg_name="workflow",
    )
    status = TaskExecutor(resolve_task=lambda name: Nested if name == "branch" else Branch).execute(task)
    assert status.state == TaskState.SUCCEEDED
    return source, status


def send(source, status, target, tmp_path, patterns=(), when="live"):
    prepared = prepare_group(
        source,
        status.task_id,
        tmp_path / "prepared",
        BUDGET,
        TaskLogReader(source),
        model_names=patterns,
        when=when,
    )
    if prepared:
        archive = tmp_path / "group.tar.gz"
        _, plans = prepared
        build_file_archive({name: plan.directory for name, plan in plans.items()}, archive)
        return Workspace(target).uploads.replace(archive, BUDGET)
    return None


@pytest.mark.parametrize("model,excluded", [("axon-v1", "axon2-0945"), ("axon2-*", "axon-v1")])
@pytest.mark.parametrize("when", ["live", "terminal"])
def test_model_views_roundtrip_without_foreign_parameters_results_steps_or_logs(
    workflow, tmp_path, model, excluded, when
):
    source, status = workflow
    target = tmp_path / "target"
    original = (task_path(source, status.task_id) / "metadata.json").read_bytes()
    applied = send(source, status, target, tmp_path, (model,), when)
    assert applied
    parent = read_entry(target, status.task_id)
    assert len(parent.children) == 2  # The model branch and shared market-input Task.
    assert parent.log_path == "" and parent.replica.log is None
    assert parent.replica.snapshot.when == when
    all_text = "\n".join(path.read_text() for path in target.glob("tasks/**/*") if path.is_file())
    assert excluded not in all_text
    assert "mixed parent log" not in all_text
    assert (task_path(source, status.task_id) / "metadata.json").read_bytes() == original
    assert len(list(target.glob("tasks/*/*/metadata.json"))) == 4


def test_excluded_restarted_branch_does_not_block_the_selected_model(workflow, tmp_path):
    source, status = workflow
    target = tmp_path / "target"
    send(source, status, target, tmp_path, ("axon2-*",))
    native = next(child for child in status.children if child.node_name.startswith("axon2-0945-"))
    metadata = read_entry(source, native.child_task_id)
    metadata.started_at += timedelta(seconds=1)
    write_task_metadata(task_path(source, native.child_task_id), metadata)
    assert task_group(source, status.task_id, ("axon-v1",))
    group = task_group(source, status.task_id, ("axon2-*",))
    assert native.child_task_id not in group
    assert all(child.child_task_id != native.child_task_id for child in group[status.task_id].children)
    # Source invocation history stays intact; a replica contains only available runs.
    assert read_entry(source, status.task_id).children == status.children
    send(source, status, target, tmp_path, ("axon2-*",))
    assert read_entry(target, status.task_id).output_params["pipelines"]["0945"]["axon2-0945"]["status"] == "done"


@pytest.mark.parametrize("model", ["axon-v1", "axon2-0945"])
@pytest.mark.parametrize("when", ["live", "terminal"])
@pytest.mark.parametrize("delete_children", [False, True])
def test_model_views_retain_owned_backtest_reports(workflow, tmp_path, model, when, delete_children):
    source, status = workflow
    directory = task_path(source, status.task_id)
    for slot, models in status.output_params["pipelines"].items():
        for name, result in models.items():
            path = directory / "outputs" / slot / name / "backtest" / "daily.parquet"
            path.parent.mkdir(parents=True)
            pl.DataFrame({"trade_date": ["20260105", "20260106"], "net_return": [0.01, -0.02]}).write_parquet(path)
            record = artifact_record(path, directory)
            result["backtest"] = {"status": "done", "output_params": {"artifacts": {"daily": record}}}
            status.output_params.setdefault("artifacts", {})[name] = record
    write_task_metadata(directory, status)
    original = (directory / "metadata.json").read_bytes()
    if delete_children:
        for path in source.glob("tasks/*/*"):
            if path != directory:
                shutil.rmtree(path)

    target = tmp_path / "target"
    assert send(source, status, target, tmp_path, (model,), when)
    parent = read_entry(target, status.task_id)
    assert "artifacts" not in parent.output_params  # The unfiltered aggregate is removed from model views.
    retained = list(task_path(target, status.task_id).glob("outputs/*/*/backtest/daily.parquet"))
    assert len(retained) == 1 and retained[0].parts[-3] == model
    relative = retained[0].relative_to(task_path(target, status.task_id)).as_posix()
    assert relative in parent.replica.files
    assert not parent.replica.files[relative].sampled
    assert retained[0].read_bytes() == (directory / relative).read_bytes()
    assert pl.read_parquet(retained[0])["net_return"].to_list() == [0.01, -0.02]
    assert (directory / "metadata.json").read_bytes() == original


@pytest.mark.parametrize("missing", ["branch", "leaf"])
@pytest.mark.parametrize("patterns", [(), ("axon2-*",)])
@pytest.mark.parametrize("when", ["live", "terminal"])
def test_deleted_child_does_not_block_archived_workflow_results(workflow, tmp_path, missing, patterns, when):
    source, status = workflow
    native = next(child for child in status.children if child.node_name.startswith("axon2-0945-"))
    branch = read_entry(source, native.child_task_id)
    removed = native.child_task_id if missing == "branch" else branch.children[-1].child_task_id
    shutil.rmtree(task_path(source, removed))
    original = (task_path(source, status.task_id) / "metadata.json").read_bytes()

    group = task_group(source, status.task_id, patterns)
    assert removed not in group
    assert all(child.child_task_id != removed for metadata in group.values() for child in metadata.children)
    target = tmp_path / "target"
    assert send(source, status, target, tmp_path, patterns, when)
    parent = read_entry(target, status.task_id)
    assert (
        parent.output_params["pipelines"]["0945"]["axon2-0945"]
        == status.output_params["pipelines"]["0945"]["axon2-0945"]
    )
    assert (task_path(source, status.task_id) / "metadata.json").read_bytes() == original
    if missing == "leaf":
        assert read_entry(source, branch.task_id).children == branch.children


def test_updating_a_view_preserves_other_remote_directories(workflow, tmp_path):
    source, status = workflow
    target = tmp_path / "target"
    send(source, status, target, tmp_path)
    previous = set(target.glob("tasks/*/*/metadata.json"))
    send(source, status, target, tmp_path, ("axon-v1",))
    assert set(target.glob("tasks/*/*/metadata.json")) == previous
    assert len(read_entry(target, status.task_id).children) == 2


@pytest.mark.parametrize("when", ["live", "terminal"])
def test_flush_waits_for_the_workflow_and_retries_through_the_same_queue(workflow, tmp_path, monkeypatch, when):
    source, status = workflow
    status.state, status.finished_at = TaskState.RUNNING, None
    write_task_metadata(task_path(source, status.task_id), status)
    target = tmp_path / "target"
    uploads = Workspace(target).uploads
    failing = [False]

    class Receiver:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def upload_archive(self, path):
            if failing[0]:
                raise OSError("temporary receiver failure")
            return uploads.replace(path, BUDGET)

    app = Application(
        workspace_dir=str(source),
        log_to_console=False,
        log_to_file=False,
        targets=[{"address": "http://receiver:1024"}],
        components={
            "task_index": {"default": {"backend": "local"}},
            "sync": {
                "selected": {
                    "backend": "local",
                    "target": "http://receiver:1024",
                    "model_names": ["axon-v1"],
                    "rules": {"workflow": when},
                }
            },
        },
    )
    component = app.context.components["sync"]["selected"]
    monkeypatch.setattr(component, "_client", Receiver)

    async def run():
        first = await component.flush()
        assert bool(first.uploaded) == (when == "live")
        status.state = TaskState.SUCCEEDED
        write_task_metadata(task_path(source, status.task_id), status)
        failing[0] = True
        failed = await component.flush()
        assert failed.deferred
        failing[0] = False
        assert (await component.flush()).uploaded
        assert not (await component.flush()).uploaded
        parent = read_entry(target, status.task_id)
        missing = parent.children[-1].child_task_id
        shutil.rmtree(task_path(target, missing))
        assert not (await component.flush()).uploaded
        assert read_entry(target, missing) is None
        status.output_params["updated"] = True
        write_task_metadata(task_path(source, status.task_id), status)
        assert (await component.flush()).uploaded
        assert read_entry(target, missing) is not None

    asyncio.run(run())


def test_terminal_group_does_not_publish_completed_children_while_parent_runs(workflow, tmp_path):
    source, status = workflow
    status.state, status.finished_at = TaskState.RUNNING, None
    write_task_metadata(task_path(source, status.task_id), status)
    with pytest.raises(SnapshotChangedError, match="not completed"):
        prepare_group(source, status.task_id, tmp_path / "prepared", BUDGET, TaskLogReader(source), when="terminal")


def test_terminal_failure_publishes_only_the_selected_model_error(workflow, tmp_path):
    source, status = workflow
    status.state, status.exit_code = TaskState.FAILED, 1
    status.error = "axon2-0945 private failure"
    status.output_params["pipelines"]["0945"]["axon2-0945"].update(error=status.error)
    write_task_metadata(task_path(source, status.task_id), status)
    target = tmp_path / "target"
    assert send(source, status, target, tmp_path, ("axon-v1",), "terminal")
    parent = read_entry(target, status.task_id)
    assert parent.state == TaskState.FAILED
    assert parent.error == "Task exited with code 1"
    assert "private failure" not in parent.model_dump_json()


def test_single_model_root_uses_its_name_and_includes_all_descendants(tmp_path):
    source = tmp_path / "source"
    task = Nested({"task_name": "axon-v1"}, workspace_path=source, reg_name="v1_research")
    status = TaskExecutor(resolve_task=lambda _: Branch).execute(task)
    status.input_params["train"] = {"task_name": ""}
    write_task_metadata(task_path(source, status.task_id), status)
    assert len(task_group(source, status.task_id, ("axon-v1",))) == 2
    assert not task_group(source, status.task_id, ("axon2-*",))


def test_terminal_policy_retains_published_model_artifacts(workflow):
    source, status = workflow
    branch = next(child for child in status.children if child.node_name.startswith("axon-v1-"))
    child = read_entry(source, branch.child_task_id)
    directory = task_path(source, child.task_id)
    (directory / "weights.bin").write_bytes(b"published weights")
    child.output_params["artifacts"]["model_weights"] = artifact_record(directory / "weights.bin", directory)
    write_task_metadata(directory, child)
    assert "weights.bin" not in {item.relative for item in plan_task(source, child.task_id, snapshot=child).files}
    assert "weights.bin" in {
        item.relative for item in plan_task(source, child.task_id, snapshot=child, live=False).files
    }


@pytest.mark.parametrize("suffix", ["", "-history"])
def test_model_nodes_match_exactly_even_when_names_overlap(tmp_path, suffix):
    source = tmp_path / "source"
    task = Workflow(
        {"pipelines": {"0945": [{"task_name": "model"}, {"task_name": "model-0945"}]}},
        workspace_path=source,
        reg_name="workflow",
    )
    status = TaskExecutor(resolve_task=lambda _: Branch).execute(task)
    assert status.state == TaskState.SUCCEEDED
    for child in status.children:
        if child.node_name != child.reg_name:
            child.node_name = child.node_name.removesuffix("-branch") + suffix + "-branch"
    write_task_metadata(task.task_dir, status)
    for model in ("model", "model-0945"):
        group = task_group(source, task.task_id, (model,))
        assert set(group[task.task_id].output_params["pipelines"]["0945"]) == {model}
        assert {child.node_name for child in group[task.task_id].children} == {"leaf", f"{model}-0945{suffix}-branch"}


def test_partial_view_rejects_unrecognized_logical_child_nodes(workflow):
    source, status = workflow
    status.children[-1].node_name = "opaque-node"
    write_task_metadata(task_path(source, status.task_id), status)
    with pytest.raises(SnapshotChangedError, match="no model node name"):
        task_group(source, status.task_id, ("axon-v1",))


def test_selecting_no_models_does_not_delete_remote_tasks(workflow, tmp_path):
    source, status = workflow
    target = tmp_path / "target"
    assert send(source, status, target, tmp_path)
    assert send(source, status, target, tmp_path, ("no-matching-model",)) is None
    assert task_path(target, status.task_id).exists()


@pytest.fixture
def large_group(workflow):
    source, status = workflow
    for identity, metadata in task_group(source, status.task_id).items():
        directory = task_path(source, identity)
        artifact = directory / "payload.bin"
        artifact.write_bytes(os.urandom(40_000))
        metadata.output_params.setdefault("artifacts", {})["payload"] = artifact_record(artifact, directory)
        write_task_metadata(directory, metadata)
    return source, read_entry(source, status.task_id)


def test_each_task_retains_its_budget_and_large_groups_split_into_bounded_archives(large_group, tmp_path):
    source, status = large_group
    budget = 100_000
    _, plans = prepare_group(source, status.task_id, tmp_path / "prepared", budget, TaskLogReader(source))
    assert sum(plan.size for plan in plans.values()) > budget
    batches = list(archive_batches(plans, budget))
    assert len(batches) > 1
    assert list(batches[-1])[-1] == task_directory(status.task_id)
    target = tmp_path / "target"
    for index, batch in enumerate(batches):
        archive = tmp_path / f"batch-{index}.tar.gz"
        expanded = build_file_archive({name: plan.directory for name, plan in batch.items()}, archive)
        assert max(expanded, archive.stat().st_size) <= budget
        Workspace(target).uploads.replace(archive, budget)
    for identity in task_group(source, status.task_id):
        replica = read_entry(target, identity).replica
        assert not replica.omitted
        assert (task_path(target, identity) / "payload.bin").read_bytes() == (
            task_path(source, identity) / "payload.bin"
        ).read_bytes()


@pytest.mark.parametrize("maximum", [1, 4])
@pytest.mark.parametrize("failure", ["exception", "incomplete"])
def test_partial_group_resumes_before_publishing_changed_parent(large_group, tmp_path, monkeypatch, maximum, failure):
    source, status = large_group
    budget = 100_000
    target = tmp_path / "target"
    completed, calls = [], []

    class Receiver:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def upload_archive(self, path):
            calls.append(path)
            if len(calls) == 2 and failure == "exception":
                raise OSError("temporary receiver failure")
            received = Workspace(target).uploads.replace(path, budget)
            if len(calls) == 2:
                return []
            completed.extend(received)
            return received

    app = Application(
        workspace_dir=str(source),
        transfer_budget_bytes=budget,
        log_to_console=False,
        log_to_file=False,
        targets=[{"address": "http://receiver:1024"}],
        components={
            "sync": {
                "selected": {
                    "backend": "local",
                    "target": "http://receiver:1024",
                    "rules": {"workflow": "live"},
                    "max_archives_per_flush": maximum,
                }
            }
        },
    )
    component = app.context.components["sync"]["selected"]
    monkeypatch.setattr(component, "_client", Receiver)

    async def run():
        first = await component.flush()
        assert first.deferred and not first.rejected
        assert read_entry(target, status.task_id) is None
        status.output_params["updated"] = True
        write_task_metadata(task_path(source, status.task_id), status)
        for _ in range(20):
            before = len(calls)
            report = await component.flush()
            assert len(calls) - before <= maximum
            assert not report.rejected
            if not report.deferred:
                break
        else:
            pytest.fail("Partial group never completed")
        assert completed[-1] == task_directory(status.task_id)
        assert len(completed) == len(set(completed))
        assert set(completed) == {task_directory(identity) for identity in task_group(source, status.task_id)}
        assert read_entry(target, status.task_id).output_params["updated"]
        assert not (await component.flush()).uploaded

    asyncio.run(run())
