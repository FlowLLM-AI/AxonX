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
  'tasks={"etl":{"args":{"end":"20240531"}},"train":{"args":{"start":"20240101","cutoff":"20240429","rounds":4}},"backtest":{"args":{"tops":[5,10,20]}}}'
```

The sample creates six accounts across two pools. The [recipe](../../axonx/plugins/a158/research.yaml) selects ETL, Train, Predict, Evaluate, Selection and Backtest. Change only `backtest.args.tops` to reuse the upstream producers. Set `train.force` to rerun training. Check the six child records in [Studio](studio.md).
