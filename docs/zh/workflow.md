# 跑通 A158 五步研究

[English](../en/workflow.md)

## 用模拟行情看第一条曲线

完成[源码安装](quickstart.md)后，在仓库根目录用第二个终端操作。使用刚建好的空工作区。第一段调用[测试里的行情生成器](../../tests/test_a158.py)，给 24 只模拟股票生成 110 个工作日的行情。只运行一次，目录已存在时会停止，避免覆盖数据。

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

样例在两个股票池中生成六个账户。[配方](../../axonx/plugins/a158/research.yaml) 选择 ETL、Train、Predict、Evaluate、Selection 和 Backtest 的实现。只修改 `backtest.args.tops` 可复用上游结果。在 `train.force` 设置强制重算。在 [Studio](studio.md) 查看六条子任务记录。
