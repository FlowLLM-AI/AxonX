"""Inputs and workspace settings for Studio queries."""

from typing import Literal

from pydantic import Field
from reme_app import Request, Settings

from axonx.core.schema.report import Key, ScheduleName, Slot, Trigger
from axonx.core.schema.result import Day, View


class ReaderSettings(Settings):
    additional_workspaces: tuple[str, ...] = ()


class StudioDataRequest(Request):
    view: View = Field(description="Studio view from list_studio_options.")
    task_name: Key
    task_id: Key
    start: Day | None = None
    end: Day | None = None
    section: Literal["detail", "curve"] = "detail"
    period: int | None = Field(None, ge=1)
    choice_id: Key = Field(description="ID of a filter combination in the selected publication.")
    day: Day | None = Field(
        None, description="Trading day (YYYYMMDD). Defaults to the last published trading day."
    )


class TaskRunsRequest(Request):
    task_name: Key | None = Field(None, description="Registered task short name.")
    task_id: Key | None = Field(None, description="ID of a single execution.")
    trigger: Trigger | None = Field(None, description="How the run started.")
    schedule_name: ScheduleName | None = Field(
        None, description="Full name of the schedule that submitted the task."
    )
    plugin: Key | None = None
    stage: Key | None = None
    parent_task_id: Key | None = None
    group: Literal["keys", "features", "labels", "metadata"] = "features"
    field_offset: int = Field(default=0, ge=0)
    representation: Literal["dense", "sparse"] | None = None
    search: str = Field(default="", max_length=256)
    include_reports: bool = Field(False, description="Include stage summaries and display blocks.")
    offset: int = Field(0, ge=0, description="Number of runs to skip, newest updates first.")
    limit: int = Field(30, ge=1, le=100, description="Maximum number of runs to return.")


class AccountsRequest(Request):
    strategy: Key | None = None
    slot: Slot | None = None
    start: Day | None = None
    end: Day | None = None
    period: int | None = Field(None, ge=1)
    filters: dict[str, str | float | bool | int] = Field(default_factory=dict, max_length=32)
    sort: Literal["gain", "drawdown", "sharpe", "turnover", "growth", "transaction_cost", "win_rate"] = "gain"
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=20, ge=1, le=100)
