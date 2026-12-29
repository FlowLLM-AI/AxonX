from pydantic import Field
from reme_app import Request, register

from ...schema.report import Key, ScheduleName, Slot, Trigger
from .base import StudioStep


class TaskRunQuery(Request):
    task_name: Key | None = Field(None, description="Registered task short name.")
    task_id: Key | None = Field(None, description="ID of a single execution.")
    trigger: Trigger | None = Field(None, description="How the run started.")
    schedule_name: ScheduleName | None = Field(
        None, description="Full name of the schedule that submitted the task."
    )
    strategy: Key | None = Field(None, description="Model family.")
    batch: Key | None = Field(None, description="Training batch.")
    slot: Slot | None = Field(None, description="Signal time in HHMM format.")
    include_reports: bool = Field(False, description="Include stage summaries and display blocks.")
    offset: int = Field(0, ge=0, description="Number of runs to skip, newest updates first.")
    limit: int = Field(30, ge=1, le=100, description="Maximum number of runs to return.")


@register("list_task_runs_step")
class ListTaskRunsStep(StudioStep):
    input_model = TaskRunQuery

    def query(self, request):
        return self.reader.task_runs(request)
