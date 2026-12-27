"""One shared reader per service. All filters and responses belong to individual calls."""

from heapq import nlargest

from reme.app import FlowError, Settings, register

from ...schema.report import Execution, TaskRecord
from ..result import LocalResults
from ..result.local import ordered
from ..result.storage import record_bytes, task_dirs
from .base import BaseStudioReader


class ReaderSettings(Settings):
    additional_workspaces: tuple[str, ...] = ()


@register("local")
class LocalStudioReader(BaseStudioReader):
    settings_model = ReaderSettings

    async def _start(self):
        assert self.app is not None
        here = self.app.paths.workspace
        roots = [here, *((here / path).resolve() for path in self.settings.additional_workspaces)]
        self._stores = tuple(LocalResults(root) for root in dict.fromkeys(roots))

    def catalog(self):
        return ordered(entry for store in self._stores for entry in store.catalog())

    def _runs(self, query):
        filters = query.model_dump(exclude_none=True, exclude={"offset", "limit", "include_reports"})
        for store in self._stores:
            for folder in task_dirs(store.workspace, query.task_name, query.task_id):
                data = record_bytes(folder / "metadata.json")
                if data is None:
                    continue
                try:
                    row = Execution.model_validate_json(data, extra="ignore")
                except ValueError:
                    continue
                if row.task_id != folder.name or row.task_name != folder.parent.name:
                    continue
                if all(getattr(row, key) == value for key, value in filters.items()):
                    yield row, data if query.include_reports else None

    def task_runs(self, query):
        # Keep the same atomic read for both the header and the requested report.
        page = nlargest(
            query.offset + query.limit, self._runs(query), key=lambda pair: (pair[0].updated, pair[0].task_id)
        )
        rows = []
        for row, data in page[query.offset :]:
            if data is not None:
                try:
                    row = TaskRecord.model_validate_json(data)
                except ValueError:
                    continue
            rows.append(row.model_dump(mode="json", exclude_none=True))
        return rows

    def detail(self, selection):
        for store in self._stores:
            data = store.detail(selection)
            if data is not None:
                return data
        raise FlowError("not_found")
