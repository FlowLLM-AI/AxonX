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
  batch=sample start=20240101 cutoff=20240429 end=20240531 \
  'tops=[5,10,20]' rounds=4
```

第一段应打印 `20240101 20240429 20240531`。第二条命令只为本次任务指定行情路径。刷新 [Studio](studio.md)，选择 `A158`、`sample`、`15:00` 和全部日期。两个股票池各有三种 Top N，每个账户有 25 个交易日。模拟日历只跳过周末。

用自己的行情时再读下一节。只想核对模拟输出，可直接看下方的阶段表。

## 使用行情快照

核对[七张输入表](tushare.md)，包括特征预热使用的历史区间。在启动 Studio 的目录下运行命令。手动任务也可以独立运行。请将示例路径替换为存放这七张表的行情目录。

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

[请求模型](../../axonx/plugins/a158/schema/plan.py)要求八位有效日期且 `start < cutoff <= end`，Top N 在 1 到 100 之间，不能重复。信号时点固定为 `1500`。

## 核对五步结果

成功后会返回父任务的 `task_id` 和包含五条阶段记录的 `result` 数组。每条记录都有自己的 `task_id`，`parent_task_id` 都指向同一个父任务。检查 `result[4].status` 是否为 `succeeded`，再用 `result[4].version` 与 [list_studio_options](queries.md) 返回的版本核对。

| 阶段 | 核对产物 |
| --- | --- |
| [a158_etl](../../axonx/plugins/a158/tasks/etl.py) | `features.parquet` · `quotes.parquet` · `columns.json` |
| [a158_train](../../axonx/plugins/a158/tasks/train.py) | `model.txt` |
| [a158_predict](../../axonx/plugins/a158/tasks/predict.py) | `scores.parquet` |
| [a158_portfolio](../../axonx/plugins/a158/tasks/portfolio.py) | `ranks.parquet` |
| [a158_backtest](../../axonx/plugins/a158/tasks/backtest.py) | [已发布的账户、持仓与订单](backtest.md) |

## 只调整 Top N

以下命令接在自有行情示例之后。沿用 `example` 的日期和训练轮数，直接用已有排名。若要更换行情快照、训练区间或模型设置，换一个批次从头运行。阶段失败时先核对[上游记录](architecture.md)。

```sh
axonx task workspace.root=./.axonx/research a158_backtest \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[10,30]' rounds=100
```

单跑回测只返回一条阶段记录，版本在 `result.version`。刷新后本批次显示新的 Top 10 和 Top 30。需要同时查看旧组合时，把它们也列入 `tops`。
