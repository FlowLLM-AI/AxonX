# Task files and publication

[中文](../zh/task-protocol.md)

Each invocation owns `tasks/<task_name>/<task_id>/`. A [TaskRef](../../axonx/core/schema/report.py) pairs those two fields. Use `parent_task_id` for grouping and `upstream` for direct data dependencies.

## Required and optional files

`run.json` tracks status, timestamps, progress and input snapshots. `args.json` records effective business parameters. Optional `report.json` contains bounded metrics, line charts and tables. ETL and Train supply `metadata.json`. [DatasetSchema](../../axonx/core/schema/artifacts.py) describes keys, ordered features, labels and metadata. ModelManifest lists models, activation dates and verified files. Each plugin owns the format of `data/`.

## Publication

[Publication](../../axonx/core/result/writer.py) writes public tables under `results/` and seals a manifest. Readers only follow `commit.json`. Every choice belongs to a producer and has a `choice_id`. A backtest publishes daily equity, positions and orders. Live and comparison views publish rankings and simulated actions. A task may commit independent outputs separately.
