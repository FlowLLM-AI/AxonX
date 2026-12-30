# Run A158 end to end

[中文](../zh/workflow.md)

## Plot your first synthetic account

After a [source install](quickstart.md), work from the repository root in terminal 2 with a fresh workspace. The Python block uses the [test data generator](../../tests/test_a158.py) to publish 110 weekdays for 24 synthetic stocks. Run it once. Directory creation fails if the sample directory already exists.

```sh
python - <<'PY'
from pathlib import Path
from runpy import run_path

demo = Path(".axonx/sample")
demo.mkdir(parents=True)
days = run_path("tests/test_a158.py")["market"](demo)
print(days[0], days[85], days[-1])
PY

AXON_MARKET_ROOT="$PWD/.axonx/sample/finance/resource/tushare" \
  axonx task workspace.root=./.axonx/research a158_research \
  batch=sample start=20240101 cutoff=20240429 end=20240531 \
  'tops=[5,10,20]' rounds=4
```

Expect `20240101 20240429 20240531` from the Python block. The market path applies only to the following task. Refresh [Studio](studio.md), select `A158`, `sample`, `15:00` and the full range. Each of two pools offers three Top N choices and each account covers 25 sessions. The sample calendar skips weekends only.

Skip to the stage table below to inspect the output. Use the next section for your own market data.

## Use a market snapshot

Verify [all seven inputs](tushare.md), including earlier sessions used for feature history. Run this command from the same directory used to start Studio. Manual tasks also work without a running service. Replace the example path with the directory containing the seven tables.

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

[Plan](../../axonx/plugins/a158/schema/plan.py) requires `start < cutoff <= end` and distinct Top N values from 1 to 100. Use eight-digit dates. The slot is `1500`.

## Verify all five stages

The command returns one parent `task_id` and a `result` array of five stage records. Each record has its own `task_id` and the same `parent_task_id`. Check that `result[4].status` is `succeeded`. Match `result[4].version` to the entry returned by [list_studio_options](queries.md).

| Stage | Artifact to inspect |
| --- | --- |
| [a158_etl](../../axonx/plugins/a158/tasks/etl.py) | `features.parquet` · `quotes.parquet` · `columns.json` |
| [a158_train](../../axonx/plugins/a158/tasks/train.py) | `model.txt` |
| [a158_predict](../../axonx/plugins/a158/tasks/predict.py) | `scores.parquet` |
| [a158_portfolio](../../axonx/plugins/a158/tasks/portfolio.py) | `ranks.parquet` |
| [a158_backtest](../../axonx/plugins/a158/tasks/backtest.py) | [Published accounts, positions and orders](backtest.md) |

## Change only Top N

This command follows the custom snapshot example. Keep the dates and rounds of `example` to reuse its rankings. Use a new batch for a different snapshot, training period or model. If a stage fails, check [its inputs](architecture.md) before retrying.

```sh
axonx task workspace.root=./.axonx/research a158_backtest \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[10,30]' rounds=100
```

A standalone backtest returns one stage record. Read `result.version`. After refresh this batch offers Top 10 and Top 30. Include any earlier choices you still want to see in `tops`.
