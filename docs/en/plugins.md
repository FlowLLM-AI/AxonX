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
dependencies = ["axonx>=0.4,<0.5"]

[project.entry-points."axonx.plugins"]
desk = "desk"

[tool.setuptools.package-data]
desk = ["plugin.yaml"]
```

## 2. Register a concrete task

Create empty `desk/__init__.py` and `desk/tasks/__init__.py` files. Add `desk/plugin.yaml` with a module path relative to `desk`.

```yaml
backends:
  - tasks.example
```

Copy the Python example in [the protocol](task-protocol.md) into `desk/tasks/example.py`. It registers `example` and writes a training curve.

## 3. Install, select and verify

Run from the directory with the new `pyproject.toml` in your AxonX environment. Explicit selection replaces the default A158 selection.

```sh
python -m pip install -e .
axonx plugin list
axonx task 'plugins=["desk"]' help name=example
axonx task 'plugins=["desk"]' workspace.root=./.axonx/demo example
```

Look for `succeeded` in the result. Start Studio against the same workspace to inspect reports. No account is published. A combined command such as `desk_research` requires all five [offline stages](architecture.md). Each stage must expose one direct task. All five tasks must share the same input schema. Only the top-level schema title may differ. See the [A158 manifest](../../axonx/plugins/a158/plugin.yaml) and [task discovery](../../axonx/core/application.py).
