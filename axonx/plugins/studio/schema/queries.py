"""Inputs and workspace settings for Studio queries."""

from pydantic import Field
from reme_app import Request, Settings

from axonx.core.schema.report import Key, ScheduleName, Slot, Trigger
from axonx.core.schema.result import Day, Version, View


class ReaderSettings(Settings):
    additional_workspaces: tuple[str, ...] = ()


class StudioDataRequest(Request):
    view: View = Field(description="Studio view from list_studio_options.")
    version: Version = Field(description="Published version of the selected view.")
    choice_id: Version = Field(description="ID of a filter combination in that version's choices.")
    day: Day | None = Field(
        None, description="Trading day (YYYYMMDD). Defaults to the latest day in the version."
    )


class TaskRunsRequest(Request):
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
