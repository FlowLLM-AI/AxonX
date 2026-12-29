"""Public contracts for research plugins."""

from ._version import __version__
from .core import AxonXApp
from .core.result import Publication
from .core.schema import Execution, Progress, TaskRecord
from .core.tasks import BaseTask, Run

__all__ = [
    "AxonXApp",
    "BaseTask",
    "Execution",
    "Progress",
    "Publication",
    "Run",
    "TaskRecord",
    "__version__",
]
