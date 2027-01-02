"""Resolve direct inputs once. Only immutable successful producers can be reused."""

from abc import abstractmethod
from dataclasses import dataclass

from finance_mcp.core.files import atomic
from pydantic import Field
from reme_app import Request

from ..result.local import committed
from ..result.storage import locate, lock, record, reference, task_dirs
from ..schedule import market_root
from ..schema import DatasetSchema, ModelManifest, TaskRecord, TaskRef
from ..schema.artifacts import checksum, digest, files_in, verify_files
from .base import BaseTask


@dataclass(frozen=True)
class Stage:
    name: str
    inputs: tuple[str, ...]
    output: str


ETL = Stage("etl", (), "dataset")
TRAIN = Stage("train", ("dataset",), "model")
PREDICT = Stage("predict", ("dataset", "model"), "prediction")
EVALUATE = Stage("evaluate", ("prediction", "dataset"), "evaluation")
SELECTION = Stage("selection", ("prediction", "dataset"), "selection")
BACKTEST = Stage("backtest", ("selection", "dataset"), "account")
STAGES = {s.name: s for s in (ETL, TRAIN, PREDICT, EVALUATE, SELECTION, BACKTEST)}


class StageRequest(Request):
    upstream: dict[str, TaskRef] = Field(default_factory=dict)
    force: bool = False

    @classmethod
    def override(cls, defaults, overrides):
        return defaults | overrides


def validate(folder, role, plugin):
    row = TaskRecord.model_validate(record(folder / "run.json"))
    if (
        row.plugin != plugin
        or row.status != "succeeded"
        or row.reused_from
        or row.stage not in STAGES
        or STAGES[row.stage].output != role
        or reference(folder) != {"task_name": row.task_name, "task_id": row.task_id}
    ):
        raise ValueError("Invalid upstream producer")
    if "args.json" not in row.files:
        raise ValueError("Missing input checksum")
    verify_files(folder, row.files)
    if role == "model":
        raw = record(folder / "metadata.json")
        manifest = ModelManifest.model_validate({"models": raw["models"]})
        for item in manifest.models:
            verify_files(folder, item.files)
    if role == "account" and not committed(folder, verify=True):
        raise ValueError("Unpublished account")
    return row


def resolve(workspace, ref, role, plugin):
    folder = locate(workspace, ref.model_dump())
    alias = folder
    row = TaskRecord.model_validate(record(folder / "run.json"))
    if row.reused_from:
        if (
            row.status != "succeeded"
            or row.plugin != plugin
            or (row.task_name, row.task_id) != (ref.task_name, ref.task_id)
        ):
            raise ValueError("Invalid reuse source")
        folder = locate(workspace, row.reused_from.model_dump())
    producer = validate(folder, role, plugin)
    if row.reused_from and signature(row, record(alias / "args.json")) != signature(
        producer, record(folder / "args.json")
    ):
        raise ValueError("Mismatched reuse source")
    return folder


def signature(row, args):
    return digest(
        [
            row.plugin,
            row.task_name,
            row.stage,
            row.implementation,
            args,
            row.snapshot,
            {k: v.model_dump() for k, v in row.upstream.items()},
        ]
    )


def cached(run, key, role):
    candidates = []
    for folder in task_dirs(run.workspace, run.record.task_name):
        try:
            raw = record(folder / "run.json")
        except ValueError:
            continue
        if (
            isinstance(raw, dict)
            and raw.get("status") == "succeeded"
            and not raw.get("reused_from")
            and isinstance(raw.get("finished"), str)
        ):
            candidates.append((raw["finished"], folder, raw))
    for _, folder, raw in sorted(candidates, reverse=True):
        try:
            if signature(TaskRecord.model_validate(raw), record(folder / "args.json")) != key:
                continue
            validate(folder, role, run.record.plugin)
        except (KeyError, ValueError, FileNotFoundError):
            continue
        return TaskRef(**reference(folder))


class OfflineTask(BaseTask):
    input_model = StageRequest
    contract: Stage

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        cls.stage = cls.contract.name

    @classmethod
    def inputs(cls, config, paths):
        return {"market_root": str(market_root(config, paths))} if cls.contract == ETL else {}

    def prepare(self, ctx, args, run, **sources):
        """Freeze external snapshots and normalize effective arguments before cache lookup."""
        return args

    def compute(self, ctx, args, run):
        stage = self.contract
        if set(args.upstream) != set(stage.inputs):
            raise ValueError(f"Expected upstream roles {stage.inputs}")
        sources = {
            role: resolve(run.workspace, ref, role, run.record.plugin) for role, ref in args.upstream.items()
        }
        for role, source in sources.items():
            upstream = record(source / "run.json")["upstream"]
            if (
                role in ("prediction", "selection")
                and stage != EVALUATE
                and upstream["dataset"] != reference(sources["dataset"])
            ):
                raise ValueError("Mixed research datasets")
        run.record.upstream = {k: TaskRef(**reference(v)) for k, v in sources.items()}
        run.record.force = args.force
        request = args.model_copy(update={"upstream": {}, "force": False})
        effective = self.prepare(ctx, request, run, **sources)
        values = effective.model_dump(mode="json", exclude={"force", "upstream"}, exclude_none=True)
        run.args(values)
        key = signature(run.record, values)
        run.resources.enter_context(lock(run.workspace, "offline", key))
        ctx.check_cancelled()
        if (
            ctx.inputs["tasks"][ctx.task_name]["cacheable"]
            and not args.force
            and (found := cached(run, key, stage.output))
        ):
            run.record.reused_from = found
            return
        run.data.mkdir()
        result = self.execute_stage(ctx, effective, run, **sources)
        if stage in (ETL, TRAIN):
            expected = DatasetSchema if stage == ETL else ModelManifest
            if not isinstance(result, expected):
                raise ValueError("Missing output description")
            atomic(run.directory / "metadata.json", result.model_dump(mode="json", exclude_none=True))
            run.record.files["metadata.json"] = checksum(run.directory / "metadata.json")
        if stage == TRAIN:
            for model in result.models:
                verify_files(run.directory, model.files)
        elif stage == BACKTEST:
            run.publish(result)
        else:
            files = files_in(run.directory, run.data)
            if not files:
                raise ValueError("Missing output data")
            run.record.files.update(files)
        run.record.files["args.json"] = checksum(run.directory / "args.json")
        ctx.check_cancelled()

    @abstractmethod
    def execute_stage(self, ctx, args, run, **sources):
        """Read only the supplied producers. Write new data into run.data."""
