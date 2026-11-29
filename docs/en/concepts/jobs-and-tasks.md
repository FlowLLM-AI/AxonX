# Jobs, Tasks and Lifecycle

Jobs expose application capabilities. Tasks execute synchronous research and persist evidence. CLI, HTTP, MCP and Studio access the same configured Jobs; native Task execution is a separate CLI operation.

![Job command ownership, Task execution and persisted evidence](../../figures/concepts/task-execution.svg)

## Comparison

| Concept    | Execution                                 | Ownership and output                                 |
| ---------- | ----------------------------------------- | ---------------------------------------------------- |
| Job        | Asynchronous Steps                        | Application; `JobResponse` and optional events       |
| Task       | Synchronous steps and children            | CLI execution process; metadata, files and exit code |
| Task index | Reads workspace records                   | Application; summaries, graphs and streams           |
| Daemon     | Supervises service and scheduled commands | Host; process lifecycle and updates                  |

## From names to execution identity

`task_type`, registration and `task_name` form `type#registration#instance`. The current execution is identified by metadata `started_at`. Runtime ownership uses `machine_id`, `pid`, `process_started_at`, optional reachable `execution_target`, and source `workspace_dir`.

A registration such as `demo` resolves a class; `task_name` identifies an instance, for example `base#demo#check`.

## Task types

Task types describe responsibility, independently of parent/child relationships. `online` owns a daily online workflow and its retained results; `compare` owns prediction reconciliation; `research` owns an offline research chain. Their directories are `tasks/online/`, `tasks/compare/` and `tasks/research/`. `inference` remains the fixed-model inference execution type. Leaf stages retain `api`, `etl`, `analysis`, `train`, `predict`, `portfolio` and `backtest`; `base` is for generic Tasks. Generated names use `tmp/tasks/<type>/` instead.

## Local and remote execution

Local `exec` runs in the CLI process. `exec --target HOST:PORT` calls the destination's `cli` Job, which owns a child command and streams stdout/stderr until completion. HTTP/MCP callers can invoke `cli` with `argv: ["exec", "--task", "demo", ...]`. A command response contains stdout, stderr, exit_code and truncation flags. The default cli Job continues after connection closure, drains stdout/stderr and discards unobserved output events. Use Task kill to stop execution; service shutdown stops its command groups. Inspect evidence before retrying.

## Choosing an abstraction

Use `BaseTask` for research, `run_task()` for synchronous child calls, a Job Step for an asynchronous application capability, and a Component for a reusable managed resource. Plugins register Tasks only; framework providers are supplied explicitly during application composition.

## State meanings

Task states are `running`, `succeeded`, `failed`. A successful result has exit code 0. Process termination and exceptions lead to failure; individual step states also include pending, waiting, done, missed and skipped. A business window can be incomplete without the entire Task failing.

## Step progress

The executor runs synchronous callables from `build_task_steps()`, records their progress and timings, and closes resources before building final output. `report_progress()` supports named substeps; stop background producers before lifecycle completion. `publish_output()` persists a validated partial output.

## Lifecycle record publication

`metadata.json` is the current lifecycle document. Atomic replacement publishes complete snapshots; a step event journal supports observation. Final metadata contains typed business output and terminal state together. The runtime holds the existing file lock at `persistent/task.lock` throughout execution and replacement. Concurrent same-ID executions are rejected without a shared lock directory. Arbitrary filesystem deletion remains the caller’s responsibility.

## Rerunning a fixed name

The runtime verifies that an existing execution is stopped, rejects unverified/foreign running records, then replaces current files while retaining `persistent/`. Anonymous generated-name collisions are rejected. Explicit reruns advance `started_at`; the directory is not an immutable history store. Consume/pin artifacts before replacing their producer. After each Task finishes, the runtime appends one complete terminal metadata JSON object to `persistent/history.jsonl`, including inputs, outputs, child calls and artifact revisions. Failed executions and reconciled dead processes also append one terminal record. Running updates remain in `metadata.json`. Appends are locked, flushed and recover an incomplete trailing line. The history retains metadata rather than old payloads.

## Waiting and termination

`wait_task` captures the current `started_at` internally and fails if it changes. Queries do not reconcile stale running states. Startup checks and explicit `kill` can settle confirmed dead local records. Permission errors and foreign processes remain unverified.

`axonx kill --task-id ID --timeout 5 --force false` verifies identity, stops descendants and the root execution, and rereads records. Children share the root's process. Remote kill uses the execution machine and workspace. No observation or deletion should be treated as process termination.

[Task contracts](../reference/task-contracts.md) · [Task management](../guides/task-management.md)
