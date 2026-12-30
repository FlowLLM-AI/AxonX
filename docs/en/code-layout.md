# Code map

[中文](../zh/code-layout.md)

## Find the owner

| Question | Open | Check |
| --- | --- | --- |
| How does a strategy load? | [Host](../../axonx/core/application.py) · [entry point](../../pyproject.toml) · [manifest](../../axonx/plugins/a158/plugin.yaml) | `axonx plugin list` and `axonx task help` |
| How do stages run together? | [A158 parent](../../axonx/plugins/a158/tasks/research.py) · [stage calls](../../axonx/core/tasks/research.py) | [Workflow](workflow.md) |
| What built this result? | [Task](../../axonx/core/tasks/base.py) · [lineage](../../axonx/core/tasks/offline.py) | [A158 tests](../../tests/test_a158.py) |
| Which results are visible? | [Publication](../../axonx/core/result/writer.py) · [commit and recovery](../../axonx/core/result/local.py) · [reader](../../axonx/plugins/studio/components/studio_reader/local.py) | [Query tests](../../tests/test_queries.py) |
| When does a task launch? | [DailyClockStep](../../axonx/plugins/daily/steps/clock.py) · [planner](../../axonx/plugins/daily/components/daily_planner/local.py) | [Schedule tests](../../tests/test_schedule.py) |

[Studio](../../axonx/plugins/studio/plugin.yaml) binds the [requests and settings](../../axonx/plugins/studio/schema/queries.py) to [query Steps](../../axonx/plugins/studio/steps/queries.py) and a shared reader. [Daily](../../axonx/plugins/daily/plugin.yaml) registers the planner and clock. A deployment supplies its own schedules.

## Follow a strategy

[A158](workflow.md) reads a [plan](../../axonx/plugins/a158/schema/plan.py). Check [features](../../axonx/plugins/a158/data/features.py), [labels](../../axonx/plugins/a158/data/labels.py), [training](../../axonx/plugins/a158/strategy/model.py), [scores](../../axonx/plugins/a158/tasks/predict.py), [pools](../../axonx/plugins/a158/tasks/portfolio.py) and [simulation](../../axonx/plugins/a158/strategy/simulation.py) in order.

## Check the display contract

Start with [reports](../../axonx/core/schema/report.py) and [result types](../../axonx/core/schema/result.py). Keep [API types](../../studio/src/api.ts), [selection](../../studio/src/selection.ts), [report rendering](../../studio/src/reports.tsx) and [protocol examples](task-protocol.md) in sync.

## Verify a change

After the [source install](quickstart.md), run `python -m pytest -q` and `ruff check axonx tests`. Run `npm test` and `npm run build` under `studio/` for browser changes. The [documentation build](../../website/README.md) is separate from the application assets.

After editing examples, run `python -m pytest -q tests/test_queries.py -k documented_protocol_examples` to validate the JSON in both languages. Run `npm run build` from [website](../../website/README.md) to check commands, navigation, source links and figures.
