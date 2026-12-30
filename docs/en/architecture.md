# Applications and tasks

[中文](../zh/architecture.md)

[AxonXApp](../../axonx/core/application.py) assembles the application. The [default](../../axonx/builtin/config/default.yaml) selects [Studio](../../axonx/plugins/studio/plugin.yaml) and [A158](../../axonx/plugins/a158/plugin.yaml). Use `config=studio` to browse existing results. Select [Daily](../../axonx/plugins/daily/plugin.yaml) when a deployment needs a planner and clock step. An explicit `plugins` list selects just those plugins and their dependencies. With `plugins=[]`, only framework jobs remain.

`core/` holds the execution, publication and workspace contracts. Each plugin declares inputs and settings in `schema/`. Components manage shared resources, Steps handle requests and Tasks coordinate independent computations. A158 loads its `data/` and `strategy/` code when the corresponding task runs.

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

The [A158 manifest](../../axonx/plugins/a158/plugin.yaml) registers [a158_research](../../axonx/plugins/a158/tasks/research.py) alongside its five [offline stages](workflow.md). The [parent task](../../axonx/core/tasks/research.py) calls each stage with the same plan using `ctx.run_task()`. All stages run synchronously in the parent process. Each has its own ID and artifact directory. A failure or cancellation stops the remaining stages. You can run any stage on its own once its inputs are ready.

[OfflineTask](../../axonx/core/tasks/offline.py) locks the strategy, batch and slot. It follows `source.json` references to successful producers, checks the required files, hard-links prior artifacts and atomically replaces the stage checkpoint in `dataset.json`. A reused stage records the original ID in `reused_from`. Ambiguous producers and incomplete chains stop execution. Replaying the same plan reuses ETL even if the underlying market data changed. Choose a new batch to rebuild from a new snapshot or change the model. A different Top N can use the existing ranking.

See [the artifact table](workflow.md) for each handoff.

## Publish a result

[BaseTask](../../axonx/core/tasks/base.py) records progress before running the computation and records the exception type on failure. [Publication](../../axonx/core/result/writer.py) prepares and validates the account. [LocalResults](../../axonx/core/result/local.py) commits the version. Until then, Studio can show reports but cannot select the new account. See the [protocol](task-protocol.md).
