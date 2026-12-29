# Run A158 end to end

## Try a synthetic market

From a [source install](quickstart.md), run this test at the repository root. It publishes temporary tables for 24 synthetic stocks across 110 weekday sessions. It invokes the actual CLI and checks the published account through the SDK.

```sh
python -m pytest tests/test_a158.py::test_research -q
```

Look for `1 passed`. [The assertions](../../tests/test_a158.py) check five distinct IDs, a published version and 25 daily records. The test uses temporary directories. To see accounts in your own Studio, run the next example.

## Use a market snapshot

Verify [all seven inputs](tushare.md), including earlier sessions used for feature history. Run this command from the same directory used to start Studio. Manual tasks also work without a running service. Replace the example path with the directory containing the seven tables.

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

[Plan](../../axonx/plugins/a158/schema/plan.py) requires `start < cutoff <= end` and distinct Top N values from 1 to 100. Use eight-digit dates. The slot is `1500`.

The command returns one parent `task_id` and a `result` array of five stage records. Each record has its own `task_id` and the same `parent_task_id`. Check that `result[4].status` is `succeeded`. Match `result[4].version` to the entry returned by [list_studio_options](queries.md).

| Stage | Artifact to inspect |
| --- | --- |
| [a158_etl](../../axonx/plugins/a158/tasks/etl/task.py) | `features.parquet` · `quotes.parquet` · `columns.json` |
| [a158_train](../../axonx/plugins/a158/tasks/train/task.py) | `model.txt` |
| [a158_predict](../../axonx/plugins/a158/tasks/predict.py) | `scores.parquet` |
| [a158_portfolio](../../axonx/plugins/a158/tasks/portfolio.py) | `ranks.parquet` |
| [a158_backtest](../../axonx/plugins/a158/tasks/backtest/task.py) | [Published accounts, positions and orders](backtest.md) |

## Change only Top N

Keep the batch and data settings. Run the final task alone. A change to the trained model warrants a fresh batch. If a stage fails, later tasks stop. Check [lineage](architecture.md) before rerunning.

```sh
axonx task workspace.root=./.axonx/research a158_backtest \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[10,30]' rounds=100
```
