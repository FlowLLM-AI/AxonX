# Register a strategy

[中文](../zh/plugins.md)

Publish a Python package through the `axonx.plugins` entry point. Include [plugin.yaml](../../axonx/plugins/a158/plugin.yaml) and [research.yaml](../../axonx/plugins/a158/research.yaml) in the wheel. Explicit `plugins` selects the exact plugin set.

## Implement a stage

See [A158 Train](../../axonx/plugins/a158/tasks/train.py). Register a unique name, select a stage contract and define a request for that stage. Import computation libraries inside execution. Set defaults and implementation names in the recipe. Keep data flow in Python. Replacing an implementation discards its predecessor’s defaults.
