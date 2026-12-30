# Task and Studio protocol

[中文](../zh/task-protocol.md)

Protocol version 1. Use [TaskRecord](../../axonx/core/schema/report.py) to describe one execution. A [Manifest](../../axonx/core/schema/result.py) describes a published view. A task can report useful progress without publishing a view.

## Implement one task

[BaseTask](../../axonx/core/tasks/base.py) derives from the framework task and owns status, reports and publication. Implement `compute(self, ctx, args, run)`. A strategy that joins the five-stage research command subclasses [OfflineTask](../../axonx/core/tasks/offline.py) and implements `execute_stage(self, ctx, args, run, info)`. Long operations should call `ctx.check_cancelled()`.

Import `OfflineTask` and `ResearchTask` from `axonx.core.tasks`. Override the task class method `inputs(cls, config, paths)` to select the deployment values needed in that task process. Read them through `ctx.inputs`. For a custom planner, subclass `BaseDailyPlanner` or `LocalDailyPlanner` from `axonx.plugins.daily.components.daily_planner`. Extend `PlannerSettings` from `axonx.plugins.daily.schema` for additional settings.

The [research parent](../../axonx/core/tasks/research.py) derives directly from `reme_app.BaseTask`. It passes the plan to each stage with `ctx.run_task()`. The host resolves the market path before launch and provides it to the parent and ETL stage through `ctx.inputs["market_root"]`. Studio lists one record per `axonx.BaseTask` child. A complete run produces five records with the same `parent_task_id`. A stage run directly omits that field.

Save this task as `tasks/example.py` in [the example package](plugins.md). Its manifest lists `tasks.example`. Register the concrete class in its defining module.

```python
from reme_app import register
from axonx import BaseTask


@register("example")
class Example(BaseTask):
    def compute(self, ctx, args, run):
        run.report("etl", rows=1200)
        run.report(
            "train",
            blocks=[
                {
                    "type": "line",
                    "key": "loss",
                    "label": "Training loss",
                    "x": [1, 2, 3],
                    "y": [0.42, 0.25, 0.21],
                }
            ],
        )
```

Keyword fields become a summary. Use `blocks` for metrics, curves and tables. Store model artifacts in `run.artifacts`. For published accounts construct a [Publication](../../axonx/core/result/writer.py), write portfolios and return the prepared result. A ranking task can return `rankings(...)` with its grouping dimensions.

## Read execution records

The following examples omit the transport envelope. A single execution requires a task name, ID, state and update time. Times include an offset.

Use the registered short name for `task_name`, such as `a158_train`. A scheduled run also records the schedule owner. For a schedule configured as `intraday`, use the `full_name` returned by `list_schedules` when filtering runs, for example `axonx list_task_runs trigger=scheduled schedule_name=app.intraday`.

```json
{
  "protocol_version": 1,
  "task_name": "a158_backtest",
  "task_id": "run-a158-01",
  "trigger": "manual",
  "status": "running",
  "updated": "2026-12-18T15:10:00+08:00"
}
```

Use `include_reports=true` to expand reports for the requested page of runs. Here a fictional Ridge task supplies extra metrics. Studio can display them without a strategy-specific query.

```json
{
  "protocol_version": 1,
  "task_name": "ridge_train",
  "task_id": "run-ridge-01",
  "trigger": "manual",
  "status": "running",
  "updated": "2026-12-18T16:00:00+08:00",
  "strategy": "ridge", "batch": "spring", "slot": "1435",
  "reports": [
    {
      "stage": "train",
      "summary": {"seed_count": 8},
      "blocks": [
        {"type": "metric", "key": "valid_ic", "label": "Validation IC", "value": 0.036},
        {"type": "line", "key": "loss", "label": "Training loss", "x": [1, 2, 3], "y": [0.34, 0.25, 0.21]},
        {"type": "table", "key": "members", "label": "Seed results",
         "columns": [{"key": "seed", "label": "Seed"}, {"key": "ic", "label": "IC"}],
         "rows": [{"seed": 0, "ic": 0.035}, {"seed": 1, "ic": 0.037}]}
      ]
    }
  ]
}
```

States include `running`, `succeeded`, `failed` and `cancelled`. An abrupt process exit can leave a stale running record. Check the originating process. Missing values and zero have different meanings.

## Choose a published result

A backtest has daily account values, holdings and orders. An online ranking has a trading date, signal slot, model version and ranked securities. An evening comparison references the original online version. These are sample entries from `list_studio_options`.

```json
[
  {
    "protocol_version": 1, "task_name": "a158_backtest", "task_id": "run-a158-01",
    "version": "00000000000000000000000000000001", "view": "backtest",
    "strategy": "a158", "batch": "demo", "slot": "1500", "day": "20261218",
    "published_at": "2026-12-18T07:20:00+00:00",
    "filters": [{"key": "pool", "label": "Pool"}, {"key": "top", "label": "Top N"}],
    "choices": [{"id": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "pool": "all", "top": 5}, {"id": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "pool": "hs300", "top": 10}]
  },
  {
    "protocol_version": 1, "task_name": "ridge_online", "task_id": "run-online-01",
    "version": "00000000000000000000000000000002", "view": "online",
    "strategy": "ridge", "strategy_label": "Ridge", "batch": "spring", "slot": "1435", "day": "20261221",
    "published_at": "2026-12-21T06:35:20+00:00",
    "model_version": "ridge-2026-01",
    "filters": [{"key": "pool", "label": "Pool"}, {"key": "ema", "label": "EMA", "unit": "%"}, {"key": "top", "label": "Top N"}],
    "choices": [{"id": "cccccccccccccccccccccccccccccccc", "pool": "all", "ema": 0, "top": 5}, {"id": "dddddddddddddddddddddddddddddddd", "pool": "all", "ema": 60, "top": 20}]
  }
]
```

Use `filters` for display order and `choices` for the actual combinations. Never construct the Cartesian product of filter values. Use [get_studio_data](queries.md) with the selected entry's view, version and choice ID. Pass an optional `day` as `YYYYMMDD`. Backtests default to the final day. Online and comparison pages share their trading day.

Compare versions only when their signal time, model, prior state and rules agree. Take each side's Top N first, then join by security code. Leave a missing rank empty.

## Commit and recover

Each `tasks/<task_name>/<task_id>/` directory holds private inputs, `metadata.json`, artifacts and any prepared `results/<version>/manifest.json`. Only `commit.json` makes a validated publication visible. A reader can follow `source.json` to find the producer of reused files. Browsers receive public fields and version IDs. Paths, raw errors and weights stay local.

[LocalResults](../../axonx/core/result/local.py) publishes a group together. Incomplete or cancelled work leaves the previous result readable. The display protocol version is independent of the strategy's model version.

## Test the boundary

Run `python -m pytest tests/test_queries.py -q` to validate the JSON samples, authorization, replacement versions and concurrent publishers. Confirm a report is visible before an account exists, old versions remain readable and a choice from another version is rejected.
