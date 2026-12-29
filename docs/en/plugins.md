# Write a task plugin

The smallest useful plugin reports a progress curve. It does not need market data or a separate UI. In a new directory, add the following files alongside `pyproject.toml`.

## 1. Declare the package

`pyproject.toml`

```toml
[build-system]
requires = ["setuptools>=77"]
build-backend = "setuptools.build_meta"

[project]
name = "desk-example"
version = "0.1.0"
dependencies = ["axonx"]

[project.entry-points."axonx.plugins"]
desk = "desk"

[tool.setuptools.package-data]
desk = ["plugin.yaml"]
```

## 2. Register a concrete task

Give `desk/__init__.py` and `desk/tasks/__init__.py` a short docstring and `__all__ = []`. Add `desk/plugin.yaml` with a module path relative to `desk`.

```yaml
backends:
  - tasks.example
```

Copy the Python example in [the protocol](task-protocol.md) into `desk/tasks/example.py`. It registers `example` and writes a training curve.

## 3. Install, select and verify

Run from the directory with the new `pyproject.toml` in your AxonX environment. The explicit list selects only `desk`. The default selects `studio` and `a158`.

```sh
pip install -e .
axonx plugin list
axonx task 'plugins=["desk"]' help name=example
axonx task 'plugins=["desk"]' workspace.root=./.axonx/demo example
```

Look for `succeeded` in the result. Start Studio against the same workspace to inspect reports. No account is published.

## 4. Run multiple stages

To add `desk_research`, register a [ResearchTask](../../axonx/core/tasks/research.py) subclass. Set `input_model` to the shared plan and `stages` to the ordered names of the five direct tasks. Include the parent and stage modules in `plugin.yaml`. See the [A158 parent](../../axonx/plugins/a158/tasks/research.py) and [manifest](../../axonx/plugins/a158/plugin.yaml). The parent calls each stage in the same process. Each stage acquires its own batch lock.
