# Applications and tasks

AxonX supplies the host, task lifecycle, result publication, query Jobs and scheduler. A [strategy plugin](plugins.md) owns its request model and calculations. Installing a package makes it discoverable. The host loads only selected plugins.

![Tasks write to the workspace. Studio reads runs and published versions.](../figure/publication.svg)

## Jobs and Tasks

| Unit | Responsibility | Example |
| --- | --- | --- |
| Component | Reusable resource owned by a process | Local results reader |
| Step | One operation inside a Job | Validate a selection |
| Job | A sequence of Steps exposed to a client or a schedule | List published versions |
| Task | An independent calculation with an execution ID | Train LightGBM |

A manual task belongs to the CLI that launched it. An internal scheduled Job can submit tasks to the daemon. These retain their process and execution IDs across worker replacement. Normal daemon shutdown cancels managed work. Independent CLI runs have their own lifecycle. See [scheduling](studio-components.md).

## Follow one batch

[Application.task_sequences](../../axonx/core/application.py) looks for one direct implementation of each [offline stage](../../axonx/core/tasks/base.py) from the same plugin. All five tasks must share an input schema. The resulting `a158_research` command passes one plan to five separate processes. Each gets a new ID. The first failure stops the sequence.

[OfflineTask](../../axonx/core/tasks/offline.py) locks the strategy, batch and slot. It follows `source.json` references to successful producers, checks the required files, hard-links prior artifacts and atomically replaces the stage checkpoint in `dataset.json`. A reused stage records the original ID in `reused_from`. Ambiguous producers and incomplete chains stop execution. A new model needs a fresh batch. A different Top N can use the existing ranking.

See [the artifact table](workflow.md) for each handoff.

## Publish a result

[BaseTask](../../axonx/core/tasks/base.py) records progress before running the computation and records the exception type on failure. [Publication](../../axonx/core/result/writer.py) prepares and validates the account. [LocalResults](../../axonx/core/result/local.py) commits the version. Until then, Studio can show reports but cannot select the new account. See the [protocol](task-protocol.md).
