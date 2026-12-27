"""Public contracts for research plugins."""

from ._version import __version__
from .components.result import Publication
from .core.application import Application
from .schema.report import Execution, Progress, TaskRecord
from .task import BaseTask, Run

__all__ = [
    "Application",
    "BaseTask",
    "Execution",
    "Progress",
    "Publication",
    "Run",
    "TaskRecord",
    "__version__",
]
