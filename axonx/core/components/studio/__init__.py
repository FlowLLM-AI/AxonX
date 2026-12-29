"""Read-only Studio data providers."""

from .base import BaseStudioReader
from .local import LocalStudioReader

__all__ = ["BaseStudioReader", "LocalStudioReader"]
