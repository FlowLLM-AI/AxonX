"""Task directories, bounded reads of shared files and cross-process locks."""

import errno
import fcntl
import json
import os
import re
import time
from contextlib import contextmanager
from hashlib import sha256

from finance_mcp.utils.files import checked
from pydantic import TypeAdapter, ValidationError

from ...schema.report import RunName

_task_name = TypeAdapter(RunName)


def validate_task_name(name: str) -> str:
    try:
        return _task_name.validate_python(name)
    except ValidationError as exc:
        raise ValueError(f"Invalid task name {name!r}: {exc.errors()[0]['msg']}") from None


def segment(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,96}", value):
        raise ValueError("Unsafe task identifier")
    return value


def task_dir(workspace, name, task_id):
    return checked(workspace, "tasks", validate_task_name(name), segment(task_id))


def _retry(operation):
    """Reopen paths after a transient stale handle on a shared mount."""
    for delay in (0.05, 0.1):
        try:
            return operation()
        except OSError as exc:
            if exc.errno != errno.ESTALE:
                raise
            time.sleep(delay)
    return operation()


def directories(root):
    def scan():
        with os.scandir(root) as entries:
            return [
                root / e.name
                for e in entries
                if e.is_dir(follow_symlinks=False) and not e.name.startswith(".")
            ]

    try:
        return _retry(scan)
    except FileNotFoundError:
        return []


def task_dirs(workspace, name=None, task_id=None):
    root = checked(workspace, "tasks")
    parents = [checked(root, validate_task_name(name))] if name else directories(root)
    for parent in parents:
        if task_id:
            yield checked(parent, segment(task_id))
        else:
            yield from directories(parent)


def record_bytes(path):
    """Only missing records are optional. Never turn an I/O failure into an empty listing."""

    def load():
        with open(path, "rb", opener=lambda name, flags: os.open(name, flags | os.O_NOFOLLOW)) as stream:
            return stream.read()

    try:
        return _retry(load)
    except FileNotFoundError:
        return None


def record(path):
    data = record_bytes(path)
    return json.loads(data) if data is not None else None


@contextmanager
def lock(workspace, *key):
    """Scope coordination to a single batch or signal across machines."""
    suffix = sha256(json.dumps(key).encode()).hexdigest()
    path = checked(workspace, "tasks", f".{suffix}.lock")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a+b") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def reference(folder):
    return {"task_name": folder.parent.name, "task_id": folder.name}


def locate(workspace, ref):
    return task_dir(workspace, ref["task_name"], ref["task_id"])
