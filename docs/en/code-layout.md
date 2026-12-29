# Code map

## Find the owner

| Question | Open | Check |
| --- | --- | --- |
| How does a strategy load? | [Host](../../axonx/core/application.py) · [entry point](../../pyproject.toml) · [manifest](../../axonx/plugins/a158/plugin.yaml) | `axonx plugin list` and `axonx task help` |
| How do stages run together? | [A158 parent](../../axonx/plugins/a158/tasks/research.py) · [stage calls](../../axonx/core/tasks/research.py) | [Workflow](workflow.md) |
| What built this result? | [Task](../../axonx/core/tasks/base.py) · [lineage](../../axonx/core/tasks/offline.py) | [A158 tests](../../tests/test_a158.py) |
| Which results are visible? | [Publication](../../axonx/core/result/writer.py) · [commit and recovery](../../axonx/core/result/local.py) · [reader](../../axonx/core/components/studio/local.py) | [Query tests](../../tests/test_queries.py) |
| When does a task launch? | [Clock](../../axonx/core/steps/clock.py) · [planner](../../axonx/core/components/schedule/local.py) | [Schedule tests](../../tests/test_schedule.py) |

## Follow a strategy

[A158](workflow.md) reads a [plan](../../axonx/plugins/a158/schema/plan.py). Check [features](../../axonx/plugins/a158/tasks/etl/features.py), [labels](../../axonx/plugins/a158/tasks/etl/labels.py), [training](../../axonx/plugins/a158/tasks/train/model.py), [scores](../../axonx/plugins/a158/tasks/predict.py), [pools](../../axonx/plugins/a158/tasks/portfolio.py) and [simulation](../../axonx/plugins/a158/tasks/backtest/simulation.py) in order.

## Check the display contract

Start with [reports](../../axonx/core/schema/report.py) and [result types](../../axonx/core/schema/result.py). Keep [API types](../../studio/src/api.ts), [selection](../../studio/src/selection.ts), [report rendering](../../studio/src/reports.tsx) and [protocol examples](task-protocol.md) in sync.

## Verify a change

After the [source install](quickstart.md), run `python -m pytest -q` and `ruff check axonx tests`. Run `npm test` and `npm run build` under `studio/` for browser changes. The [documentation build](../../website/README.md) is separate from the application assets.
