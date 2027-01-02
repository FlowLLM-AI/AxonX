# Code map

[中文](../zh/code-layout.md)

[Application](../../axonx/core/application.py) assembles plugins. [Task lifecycle](../../axonx/core/tasks/base.py) owns execution records. [Offline tasks](../../axonx/core/tasks/offline.py) resolve producers and reuse. [Results](../../axonx/core/result/local.py) verify published manifests.

## Plugins

[A158](../../axonx/plugins/a158/plugin.yaml) owns computation. [Studio](../../axonx/plugins/studio/plugin.yaml) exposes queries. Edit [the frontend](../../studio/src/main.tsx) and build it before packaging.
