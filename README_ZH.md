<h1 align="center">
  <a href="https://flowllm-ai.github.io/AxonX/zh/"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></a>
</h1>

<p align="center">
  <a href="https://flowllm-ai.github.io/AxonX/zh/getting-started/quickstart"><img src="https://img.shields.io/badge/Python-3.12%2B-2577bd?logo=python&amp;style=flat-square&amp;logoColor=white" alt="Python 3.12+"></a>
  <a href="https://pypi.org/project/axonx/"><img src="https://img.shields.io/pypi/v/axonx?logo=pypi&amp;style=flat-square&amp;logoColor=white" alt="PyPI version"></a>
  <a href="https://pypi.org/project/axonx/"><img src="https://img.shields.io/pypi/dm/axonx?label=&amp;logo=pypi&amp;style=flat-square&amp;logoColor=white" alt="Monthly downloads"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/graphs/commit-activity"><img src="https://img.shields.io/github/commit-activity/m/FlowLLM-AI/AxonX?logo=github&amp;style=flat-square&amp;logoColor=white" alt="GitHub monthly commits"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE"><img src="https://img.shields.io/badge/-Apache--2.0-2577bd?logo=apache&amp;style=flat-square&amp;logoColor=white" alt="Apache 2.0"></a>
  <br>
  <a href="https://flowllm-ai.github.io/AxonX/zh/research/workflow"><img src="https://img.shields.io/badge/-A158_Backtest-6753d5?logo=python&amp;style=flat-square&amp;logoColor=white" alt="A158 backtest"></a>
  <a href="https://flowllm-ai.github.io/AxonX/zh/getting-started/studio"><img src="https://img.shields.io/badge/-Studio-1674bd?logo=react&amp;style=flat-square&amp;logoColor=white" alt="Studio"></a>
  <a href="https://flowllm-ai.github.io/AxonX/zh/"><img src="https://img.shields.io/badge/-Docs-00877d?logo=readthedocs&amp;style=flat-square&amp;logoColor=white" alt="Documentation"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md"><img src="https://img.shields.io/badge/-English-2577bd?logo=googletranslate&amp;style=flat-square&amp;logoColor=white" alt="English"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md"><img src="https://img.shields.io/badge/-Simplified_Chinese-df8014?logo=googletranslate&amp;style=flat-square&amp;logoColor=white" alt="简体中文"></a>
</p>

<p align="center">
  <strong>从一份行情快照，复现一次回测</strong>
</p>

## 💡 AxonX 是什么？

把持股数从 5 只改成 20 只，回测曲线变了。怎么确认两次用的是同一个模型？**AxonX** 会保存股票排名，让你固定行情、模型和排名，只改变持股数。

- **[A158](https://flowllm-ai.github.io/AxonX/zh/research/workflow)** 从本地行情快照计算 158 个特征，训练 LightGBM 模型，生成股票排名和回测账户。
- **[Studio](https://flowllm-ai.github.io/AxonX/zh/getting-started/studio)** 提供只读的网页界面。选中某一天，就能核对持仓、订单和净值，再追溯到产生这条曲线的任务。

![A158 五个任务分别保留执行记录，回测发布后可在 Studio 查询。](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## ✨ 为什么用 AxonX？

| 研究时遇到的问题 | 在 AxonX 里怎么查 |
| --- | --- |
| 训练时能看到哪些数据？ | 核对这次运行的日期和训练报告。训练只使用截止日前已知的标签。 |
| 改持股数需要重新训练吗？ | 一份排名可以在同一次回测里生成多个 Top N 方案。 |
| 这条曲线是哪次运行生成的？ | 用发布版本找到回测任务，再按父任务 ID 查到另外四个阶段。 |
| 自己的策略也能用 Studio 吗？ | [注册一个任务](https://flowllm-ai.github.io/AxonX/zh/plugins/management)，按照[展示协议](https://flowllm-ai.github.io/AxonX/zh/reference/task-contracts)提交报告或发布账户。 |

## 📰 最新动态

- **2026-12-30** · [Studio、Daily 和 A158 拆分为独立插件](https://github.com/FlowLLM-AI/AxonX/commit/e00fdf7103318df5d1aa2b5d8aeb5cd7616a4ee3)。默认加载 Studio 和 A158。只想浏览已有结果时，用 `config=studio` 启动。

## 🚀 快速开始

请在 Linux、macOS 或 WSL 上准备 Python 3.12+。示例使用本地生成的模拟行情。

### 1. 安装 AxonX

**从 PyPI 安装**

想了解已发布的命令行工具，可以在新建的 Python 环境中运行以下命令。

```sh
pip install axonx
axonx --help
```

**从源码安装**

要启动 Studio 并跑通下面的示例，请选源码安装。准备一个新的 Python 环境、Node.js 22.13+ 和 npm。先构建网页资源，再安装 Python 包。

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

只想查看已有回测？用 [Docker Compose](https://flowllm-ai.github.io/AxonX/zh/getting-started/quickstart#docker) 启动只读 Studio。

### 2. 启动 Studio

打开两个终端，都进入仓库根目录，激活同一个 Python 环境。**两个终端各执行一次**下面的命令，输入同一个私密令牌。

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

在**终端 A** 启动服务，保持运行。

```sh
axonx start workspace.root=./.axonx/research
```

### 3. 验证服务

在**终端 B** 执行以下命令，确认返回值中有 `"ready": true`。

```sh
axonx health_check --url http://127.0.0.1:8081
```

打开 [Studio](http://127.0.0.1:8081/)，用户名是 `studio`，密码是刚才的令牌。新工作区里还没有账户。启动 Studio 不会自动训练模型。

### 5 分钟示例 · 对比持有 5 只和 20 只股票

**第一步，生成 24 只模拟股票，运行 A158。** 在终端 B 执行一次下面的命令，确保 `.axonx/sample` 目录尚未创建。[行情生成器](https://github.com/FlowLLM-AI/AxonX/blob/main/tests/test_a158.py)会先打印起始日、截止日和结束日 `20240101 20240429 20240531`。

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

**第二步，找到发布版本。** 查看 `result` 中的五条记录，它们应该有相同的 `parent_task_id`。最后一条记录的 `status` 应为 `succeeded`。记下它的 `version`，后面可以用来核对回测结果。

**第三步，对比持仓。** 刷新 Studio，选择 `A158`、`sample`、`15:00` 和完整日期范围。固定一个股票池，先选 Top 5，再切到 Top 20，查看同一天的持仓。两个股票池各有三种持股数，你会得到 **6 个账户，每个账户有 25 个交易日**。

## 🔌 让 Agent 帮你核对一次研究

先在终端 B 看看客户端能查到什么。

```sh
axonx list_task_runs batch=sample limit=5 --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

将 MCP 客户端连接到 `http://127.0.0.1:8081/mcp`，把 `AXONX_TOKEN` 的值填入客户端的 Bearer Token 设置。令牌不要写进对话。试着这样问 Agent。

> sample 这次研究跑了哪五个任务？列出它们的状态，核对发布版本是否与回测任务一致，再告诉我每个股票池可以查看哪些持股数。

要用 `get_studio_data` 查一个账户，请从[结果目录](https://flowllm-ai.github.io/AxonX/zh/guides/overview)的同一条记录中取出 `view`、`version` 和选项 ID。体验结束后在终端 A 按 Ctrl+C 停止服务。

## 🧠 AxonX 如何工作？

每个阶段都有独立的执行 ID。沿着下表保存的文件，可以从行情快照一路核对到回测账户。

| 阶段 | 产物 | 可以核对什么 |
| --- | --- | --- |
| [准备数据](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/etl.py) | `features.parquet`、`quotes.parquet`、`columns.json` | 特征列和估值所用的行情 |
| [训练](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/train.py) | `model.txt` | 训练得到的模型及其训练区间 |
| [预测](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/predict.py) | `scores.parquet` | 每只股票每天的得分 |
| [排名](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/portfolio.py) | `ranks.parquet` | 全市场和沪深 300 各自的排名 |
| [回测](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/backtest.py) | 已发布的账户 | 每日净值、持仓和订单 |

如果[只改 Top N](https://flowllm-ai.github.io/AxonX/zh/research/workflow)，复用已有排名，单独重跑 `a158_backtest` 即可。记得把希望保留的持股数都列出来。如果换了行情快照、训练区间或模型，请使用新批次。

<details>
<summary>使用自己的行情快照</summary>

先检查[七张输入表](https://flowllm-ai.github.io/AxonX/zh/research/tushare)，替换下面的行情路径，在启动 Studio 的目录中执行命令。

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

在 Studio 中打开 `example` 批次。解读曲线前，先了解[收盘价模拟、费用和交易约束](https://flowllm-ai.github.io/AxonX/zh/research/backtest)。

</details>

## 🤝 社区与贡献

[反馈问题](https://github.com/FlowLLM-AI/AxonX/issues)时，请附一份最小的模拟数据示例，并指出从哪个阶段开始出现差异。开发插件可从[代码导航](https://flowllm-ai.github.io/AxonX/zh/dev_guide)开始。[Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md) 和[文档站](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md) 分别构建。

[贡献指南](https://github.com/FlowLLM-AI/AxonX/blob/main/CONTRIBUTING_ZH.md)介绍了开发环境、测试与打包。

## 📚 文档

| 目标 | 继续阅读 |
| --- | --- |
| 快速开始 | [安装与启动](https://flowllm-ai.github.io/AxonX/zh/getting-started/quickstart) · [读懂 Studio](https://flowllm-ai.github.io/AxonX/zh/getting-started/studio) |
| 研究流程 | [A158 五步](https://flowllm-ai.github.io/AxonX/zh/research/workflow) · [行情输入](https://flowllm-ai.github.io/AxonX/zh/research/tushare) · [核对回测](https://flowllm-ai.github.io/AxonX/zh/research/backtest) |
| 运行手册 | [查询接口](https://flowllm-ai.github.io/AxonX/zh/guides/overview) · [工作区与调度](https://flowllm-ai.github.io/AxonX/zh/guides/deployment) · [排障](https://flowllm-ai.github.io/AxonX/zh/guides/operations) |
| 工作原理 | [应用与任务](https://flowllm-ai.github.io/AxonX/zh/concepts/architecture) · [展示协议](https://flowllm-ai.github.io/AxonX/zh/reference/task-contracts) |
| 开发者 | [编写插件](https://flowllm-ai.github.io/AxonX/zh/plugins/management) · [代码导航](https://flowllm-ai.github.io/AxonX/zh/dev_guide) |

## 👥 贡献者

感谢[所有参与 AxonX 开发的贡献者](https://github.com/FlowLLM-AI/AxonX/graphs/contributors)。

## ⚖️ 许可证

[Apache License 2.0](https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE)
