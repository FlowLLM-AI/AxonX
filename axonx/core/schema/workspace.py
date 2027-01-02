"""Workspace settings shared by Studio and research tasks."""

from pydantic import Field, field_validator
from reme_app import RuntimeConfig, Workspace


class ResearchWorkspace(Workspace):
    market_root: str | None = None

    @field_validator("market_root")
    @classmethod
    def market_directory(cls, value):
        if value is not None and (not value.strip() or "\x00" in value):
            raise ValueError("expected a market directory path or null")
        return value


class ResearchConfig(RuntimeConfig):
    workspace: ResearchWorkspace = Field(default_factory=ResearchWorkspace)
    registrations: dict = Field(default_factory=dict)
