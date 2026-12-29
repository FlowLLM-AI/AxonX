"""Resolve each offline stage from its successful producer and explicit inputs."""

import os
from abc import abstractmethod
from shutil import copytree

from finance_mcp.core.files import atomic, checked

from ..result.storage import locate, lock, record, reference, task_dirs
from ..schedule import market_root
from .base import OFFLINE, BaseTask


def research_chain(workspace, plan):
    """Return the actual producers in dependency order. Never guess between forks."""
    nodes = {}
    for folder in task_dirs(workspace):
        row = record(folder / "metadata.json")
        if not row or row["status"] != "succeeded" or row.get("reused_from") or row.get("day"):
            continue
        if (row.get("strategy"), row.get("batch"), row.get("slot")) != (plan.family, plan.batch, plan.slot):
            continue
        if row.get("stage") not in OFFLINE:
            continue
        if reference(folder) != {"task_id": row["task_id"], "task_name": row["task_name"]}:
            raise ValueError("Invalid research producer")
        parent = record(folder / "source.json")
        nodes[folder] = (row["stage"], locate(workspace, parent) if parent else None)
    if not nodes:
        return {}
    tips = nodes.keys() - {parent for _, parent in nodes.values()}
    if len(tips) != 1:
        raise ValueError("Conflicting research sources")
    cursor = tips.pop()
    chain = []
    while cursor in nodes:
        stage, parent = nodes.pop(cursor)
        chain.append((stage, cursor))
        cursor = parent
    if nodes or cursor is not None:
        raise ValueError("Broken research lineage")
    producers = {}
    for stage, folder in reversed(chain):
        if stage in producers and stage != "backtest":
            raise ValueError("Duplicate research stage")
        producers[stage] = folder
    if tuple(producers) != OFFLINE[: len(producers)]:
        raise ValueError("Invalid upstream stage")
    return producers


def checkpoint(directory, stage):
    folder = directory / "artifacts"
    info = record(folder / "dataset.json")
    if not info or info["done"] != list(OFFLINE[: OFFLINE.index(stage) + 1]):
        raise ValueError("Invalid upstream stage")
    for name, size in info["files"].items():
        path = checked(folder, name)
        if not path.is_file() or path.stat().st_size != size:
            raise ValueError(f"Missing or incomplete artifact {name}")
    return info


class OfflineTask(BaseTask):
    stage: str

    @classmethod
    def inputs(cls, config, paths) -> dict:
        return {"market_root": str(market_root(config, paths))} if cls.stage == "etl" else {}

    def dimensions(self, args):
        return {"strategy": args.family, "batch": args.batch, "slot": args.slot}

    def guard(self, run, args):
        return lock(run.workspace, "research", args.family, args.batch, args.slot)

    def compute(self, ctx, args, run):
        chain = research_chain(run.workspace, args)
        plan = args.model_dump(mode="json")
        info = {"plan": plan, "last": args.end, "done": []}
        if chain:
            stage = self.stage if self.stage in chain else next(reversed(chain))
            producer = chain[stage]
            info = checkpoint(producer, stage)
            if info["plan"] | {"tops": plan["tops"]} != plan:
                raise ValueError("Choose a new batch to change settings")
            if self.stage == stage:
                if stage != "backtest" or info["plan"]["tops"] == plan["tops"]:
                    return run.reuse(stage, producer, info.get("version"))
                info["done"].pop()
                info.pop("version", None)
            info["plan"] = plan
            atomic(run.directory / "source.json", reference(producer))
            # Stages only add files and atomically replace their own checkpoint.
            copytree(producer / "artifacts", run.artifacts, copy_function=os.link, dirs_exist_ok=True)
        if info["done"] != list(OFFLINE[: OFFLINE.index(self.stage)]):
            raise ValueError("Missing prerequisite stage")
        run.report(self.stage)
        publication = self.execute_stage(ctx, args, run, info)
        if publication:
            info["version"] = publication.version
        info["done"].append(self.stage)
        info["files"] = {
            str(p.relative_to(run.artifacts)): p.stat().st_size
            for p in run.artifacts.rglob("*")
            if p.is_file() and p.name != "dataset.json"
        }
        atomic(run.artifacts / "dataset.json", info)
        return publication or info

    @abstractmethod
    def execute_stage(self, ctx, args, run, info): ...
