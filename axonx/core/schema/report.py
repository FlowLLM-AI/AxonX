"""Only bounded, typed presentation data may cross into Studio."""

from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, TypeAdapter, ValidationError, model_validator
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

    @model_validator(mode="after")
    def aligned(self):
        keys = {c.key for c in self.columns}
        if len(keys) != len(self.columns) or any(row.keys() - keys for row in self.rows):
            raise ValueError("Unexpected columns")
        return self


Block = Annotated[Metric | Line | Table, Field(discriminator="type")]
_block = TypeAdapter(Block)


class Progress(Request):
    stage: Key
    summary: dict[Key, Scalar] = Field(default_factory=dict, max_length=32)
    blocks: list[Block] = Field(default_factory=list, max_length=16)
    omitted: int = Field(default=0, ge=0)

    @model_validator(mode="before")
    @classmethod
    def filter_blocks(cls, data):
        """Apply the same bounds to new reports and records read from another worker."""
        if not isinstance(data, dict) or not isinstance(data.get("blocks"), (list, tuple)):
            return data
        blocks = data["blocks"]
        valid = {}
        for item in blocks[:16]:
            try:
                block = _block.validate_python(item)
                if len(block.model_dump_json().encode()) <= 65536:
                    valid.setdefault(block.key, block)
            except ValidationError:
                continue
        omitted = data.get("omitted", 0)
        if not isinstance(omitted, int) or omitted < 0:
            raise ValueError("Invalid omitted count")
        return {**data, "blocks": list(valid.values()), "omitted": omitted + len(blocks) - len(valid)}


class Execution(Request):
    protocol_version: Literal[1] = 1
    task_name: Key
    task_id: Key
    parent_task_id: Key | None = None
    trigger: Trigger = "manual"
    schedule_name: ScheduleName | None = None
    status: Literal["running", "succeeded", "failed", "cancelled", "unknown"]
    updated: AwareDatetime
    strategy: Key | None = None
    batch: Key | None = None
    slot: Slot | None = None
    day: str | None = Field(default=None, pattern=r"^\d{8}$")
    stage: Key | None = None
    error: Key | None = None
    version: str | None = None
    reused_from: Key | None = None


class TaskRecord(Execution):
    reports: list[Progress] = Field(default_factory=list)
