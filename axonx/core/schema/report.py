"""Only bounded, typed presentation data may cross into Studio."""

from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, model_validator
from reme_app import Request

Key = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,96}$")]
ScheduleName = Annotated[str, Field(max_length=192, pattern=r"^[a-zA-Z0-9_-]{1,96}(\.[a-zA-Z0-9_-]{1,96})*$")]
Slot = Annotated[str, Field(pattern=r"^([01]\d|2[0-3])[0-5]\d$")]
Trigger = Literal["manual", "scheduled"]
Label = Annotated[str, Field(min_length=1, max_length=120, pattern=r"^[^<>\r\n]+$")]
Number = Annotated[float, Field(allow_inf_nan=False)]
Scalar = bool | int | Number | Label | None


class Display(Request):
    key: Key
    label: Label
    unit: Label | None = None


class Metric(Display):
    type: Literal["metric"]
    value: Scalar


class Line(Display):
    type: Literal["line"]
    x: list[Number] = Field(min_length=1, max_length=2000)
    y: list[Number | None] = Field(min_length=1, max_length=2000)

    @model_validator(mode="after")
    def aligned(self):
        if len(self.x) != len(self.y) or any(a >= b for a, b in zip(self.x, self.x[1:])):
            raise ValueError("Invalid series")
        return self


class Table(Display):
    type: Literal["table"]
    columns: list[Display] = Field(min_length=1, max_length=24)
    rows: list[dict[Key, Scalar]] = Field(max_length=100)

    @classmethod
    def preview(cls, key, label, rows):
        if not rows:
            raise ValueError("A preview needs columns")
        if len(rows) > 100:
            label += f" · {len(rows) - 100} omitted"
        return cls(
            type="table",
            key=key,
            label=label,
            columns=[Display(key=k, label=k.replace("_", " ")) for k in rows[0]],
            rows=rows[:100],
        )

    @model_validator(mode="after")
    def aligned(self):
        keys = {c.key for c in self.columns}
        if len(keys) != len(self.columns) or any(row.keys() - keys for row in self.rows):
            raise ValueError("Unexpected columns")
        return self


class TaskReport(Request):
    metrics: list[Metric] = Field(default_factory=list, max_length=32)
    charts: list[Line] = Field(default_factory=list, max_length=16)
    tables: list[Table] = Field(default_factory=list, max_length=16)

    @model_validator(mode="after")
    def bounded(self):
        blocks = [*self.metrics, *self.charts, *self.tables]
        if len({b.key for b in blocks}) != len(blocks) or any(
            len(b.model_dump_json().encode()) > 65536 for b in blocks
        ):
            raise ValueError("Duplicate or oversized report block")
        return self


class TaskRef(Request):
    task_name: Key
    task_id: Key


class TaskRecord(TaskRef):
    parent_task_id: Key | None = None
    instance: str | None = None
    plugin: Key
    stage: Key
    trigger: Trigger = "manual"
    schedule_name: ScheduleName | None = None
    status: Literal["running", "succeeded", "failed", "cancelled"] = "running"
    started: AwareDatetime
    updated: AwareDatetime
    finished: AwareDatetime | None = None
    error: str | None = None
    upstream: dict[Key, TaskRef] = Field(default_factory=dict)
    reused_from: TaskRef | None = None
    progress: dict[Key, Scalar] = Field(default_factory=dict, max_length=32)
    implementation: Key
    snapshot: dict = Field(default_factory=dict)
    force: bool = False
    files: dict[str, str] = Field(default_factory=dict)
    day: str | None = Field(default=None, pattern=r"^\d{8}$")
