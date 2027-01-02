"""Read only public projections of committed results and bounded task reports."""

from heapq import nlargest

from reme_app import FlowError, register

from axonx.core.result import LocalResults, locate
from axonx.core.result.local import ordered
from axonx.core.result.storage import record, record_bytes, task_dirs
from axonx.core.schema import DatasetSchema, TaskRecord, TaskReport
from axonx.core.schema.artifacts import checksum, model_version

from ...schema import ReaderSettings
from .base import BaseStudioReader


def presentation(workspace, folder, row, query):
    if row.reused_from:
        folder = locate(workspace, row.reused_from.model_dump())
        source = TaskRecord.model_validate(record(folder / "run.json"))
        if source.plugin != row.plugin or source.stage != row.stage or source.status != "succeeded":
            raise FlowError("not_found")
        row = source
    output = {}
    if data := record_bytes(folder / "report.json"):
        output["report"] = TaskReport.model_validate_json(data).model_dump(mode="json", exclude_none=True)
    if row.status != "succeeded" or row.stage not in ("train", "etl"):
        return output
    path = folder / "metadata.json"
    if checksum(path) != row.files["metadata.json"]:
        raise FlowError("not_found")
    info = record(path)
    if row.stage == "etl":
        schema = DatasetSchema.model_validate(info)
        groups = schema.model_dump(mode="json", exclude_none=True)
        output["counts"] = {name: len(cols) for name, cols in groups.items()}
        output["representations"] = {
            kind: sum(f.representation == kind for f in schema.features) for kind in ("dense", "sparse")
        }
        group = groups[query.group]
        fields = [
            dict(index=i + 1, **f)
            for i, f in enumerate(group)
            if query.search.casefold() in f["name"].casefold()
            and (query.representation is None or f.get("representation") == query.representation)
        ]
        output.update(total_fields=len(fields), fields=fields[query.field_offset : query.field_offset + 50])
    else:
        output["models"] = [
            {"active_from": m.get("active_from"), "version": model_version(info, m), "files": len(m["files"])}
            for m in info["models"]
        ]
    return output


@register("local")
class LocalStudioReader(BaseStudioReader):
    settings_model = ReaderSettings

    async def _start(self):
        here = self.paths.workspace
        roots = [here, *((here / p).resolve() for p in self.settings.additional_workspaces)]
        self._stores = tuple(LocalResults(root) for root in dict.fromkeys(roots))

    def catalog(self):
        return ordered(entry for store in self._stores for entry in store.catalog())

    def _runs(self, query):
        filters = query.model_dump(
            exclude_none=True,
            exclude={
                "offset",
                "limit",
                "include_reports",
                "search",
                "representation",
                "group",
                "field_offset",
            },
        )
        for store in self._stores:
            for folder in task_dirs(store.workspace, query.task_name, query.task_id):
                data = record_bytes(folder / "run.json")
                if data is None:
                    continue
                try:
                    row = TaskRecord.model_validate_json(data)
                except ValueError:
                    continue
                if row.task_id != folder.name or row.task_name != folder.parent.name:
                    continue
                if all(getattr(row, key) == value for key, value in filters.items()):
                    yield row, folder, store

    def task_runs(self, query):
        page = nlargest(
            query.offset + query.limit, self._runs(query), key=lambda item: (item[0].updated, item[0].task_id)
        )
        output = []
        for row, folder, store in page[query.offset :]:
            data = row.model_dump(mode="json", exclude_none=True, exclude={"files", "snapshot"})
            if isinstance(row.snapshot.get("market"), str):
                data["market_snapshot"] = row.snapshot["market"]
            if row.error:
                data["error"] = row.error.split(":", 1)[0]
            if query.include_reports:
                data.update(presentation(store.workspace, folder, row, query))
            output.append(data)
        return output

    def accounts(self, query):
        from axonx.core.result.query import accounts

        rows = [r for store in self._stores for r in accounts(store.workspace, query)]
        rows.sort(key=lambda r: (r["task_id"], r["choice"]["choice_id"]))
        rows.sort(
            key=lambda r: (
                r["metrics"].get(query.sort) if r["metrics"].get(query.sort) is not None else float("-inf")
            ),
            reverse=True,
        )
        return {"total": len(rows), "items": rows[query.offset : query.offset + query.limit]}

    def detail(self, selection):
        for store in self._stores:
            data = store.detail(selection)
            if data is not None:
                return data
        raise FlowError("not_found")
