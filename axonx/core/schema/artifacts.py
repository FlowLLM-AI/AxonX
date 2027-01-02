"""Descriptions and verifiable references, independent of the data layout."""

import hashlib
import json
from pathlib import Path
from typing import Annotated, Literal

from finance_mcp.core.files import checked
from pydantic import Field, PositiveInt, model_validator
from reme_app import Request

Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


def digest(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, allow_nan=False, separators=(",", ":")).encode()
    ).hexdigest()


def checksum(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f"Missing or unsafe file: {path.name}")
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def files_in(root, folder):
    result = {}
    if folder.is_symlink():
        raise ValueError("Unsafe data directory")
    for path in sorted(folder.rglob("*")):
        if path.is_symlink():
            raise ValueError("Unsafe artifact")
        if path.is_file():
            result[path.relative_to(root).as_posix()] = checksum(path)
    return result


def verify_files(root, files):
    for name, expected in files.items():
        if not name or Path(name).as_posix() != name or ".." in Path(name).parts or Path(name).is_absolute():
            raise ValueError("Invalid artifact path")
        if checksum(checked(root, name)) != expected:
            raise ValueError(f"Corrupt artifact: {name}")


class FieldSchema(Request):
    name: str = Field(min_length=1)
    dtype: str = Field(min_length=1)
    shape: tuple[PositiveInt | None, ...] | None = None
    representation: Literal["dense", "sparse"] | None = None
    description: str | None = None


class DatasetSchema(Request):
    keys: tuple[FieldSchema, ...] = ()
    features: tuple[FieldSchema, ...] = ()
    labels: tuple[FieldSchema, ...] = ()
    metadata: tuple[FieldSchema, ...] = ()

    @model_validator(mode="after")
    def distinct(self):
        for group in (self.keys, self.features, self.labels, self.metadata):
            if len({col.name for col in group}) != len(group):
                raise ValueError("Duplicate dataset field")
        return self

    @property
    def columns(self):
        return [f.name for f in self.features]


class Model(Request):
    files: dict[str, Digest] = Field(min_length=1)
    active_from: int | None = None

    @model_validator(mode="after")
    def local(self):
        if any(
            not name.startswith("data/") or ".." in Path(name).parts or str(Path(name)) != name
            for name in self.files
        ):
            raise ValueError("Expected relative data files")
        return self


class ModelManifest(Request):
    models: list[Model] = Field(min_length=1)

    @model_validator(mode="after")
    def ordered(self):
        dates = [m.active_from for m in self.models]
        if len(dates) > 1 and (None in dates or dates != sorted(set(dates))):
            raise ValueError("Ambiguous model schedule")
        return self

    def active(self, day):
        for model in reversed(self.models):
            if model.active_from is None or model.active_from <= int(day):
                return model
        raise ValueError("No active model")

    def version(self, model):
        return model_version(
            self.model_dump(mode="json", exclude_none=True), model.model_dump(mode="json", exclude_none=True)
        )


def model_version(manifest, model):
    return digest({**manifest, "models": [model]})
