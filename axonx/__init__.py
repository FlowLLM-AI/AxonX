"""Public contracts for research plugins."""

from ._version import __version__
from .core.application import Application
from .core.result import Publication
from .core.schema.report import Execution, Progress, TaskRecord
from .core.tasks import BaseTask, Run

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
