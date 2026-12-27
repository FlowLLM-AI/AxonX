<h1 align="center"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></h1>

<p align="center">
  <strong>从一份行情快照，复现一次回测</strong>
</p>

<p align="center">
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md">English</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md">简体中文</a> ·
  <a href="https://flowllm-ai.github.io/AxonX/zh/">在线文档</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE">Apache 2.0</a>
</p>

AxonX 把一次量化研究拆成一组本地任务。每次执行都在工作区保存输入、报告和产物。打开**只读 Studio**，可以跟踪进度、比较已发布的账户，也可以从一份结果查回生成它的那次执行。

![A158 五个任务分别保留执行记录，回测发布后可在 Studio 查询。](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## 能做什么？

- **查看运行记录。** 没有行情也能先启动 Studio。新工作区的结果目录为空，计算过程中的报告可以先出现。
- **复用一次研究。** 内置 A158 策略从已发布的行情快照计算 158 列特征，训练 LightGBM。调整 Top N 时可以复用排名，只重跑回测。
- **接入自己的策略。** 注册任务并上报曲线或表格，Studio 通过同一份报告协议展示不同插件的结果。

## 单机启动

使用 Python 3.12 或更高版本。选择**一种**安装方式。

**用 pip 安装。** 发布包已包含 Studio。

```sh
python -m pip install "axonx>=0.4,<0.5"
```

**从源码安装。** 另需 Node.js 22.13+ 和 npm，后续命令都在仓库根目录运行。

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
python -m pip install -e ".[dev]"
```

**终端一。** 在两个终端设置相同的私密环境变量 `AXONX_TOKEN`，再启动服务。

```sh
axonx start workspace.root=./.axonx/research
```

打开 [Studio](http://127.0.0.1:8081/)，用户名为 `studio`，密码是令牌的值。启动服务不会自动训练。

**终端二。** 应看到 `"ready": true`，全新工作区的后两条命令分别返回 `[]`。

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

## 运行一次研究

**还没有行情？** 源码安装后，运行 `python -m pytest tests/test_a158.py::test_research -q`。测试会生成临时行情，执行五步研究并核对 25 条每日记录。测试产物不会出现在上面的 Studio 工作区。

**已有行情分区时**，先核对[七张输入表](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/tushare.md)。将 `FINANCE_WORKSPACE` 指向包含 `resource/tushare` 的工作区，在与终端一相同的目录下执行。

```sh
unset AXON_MARKET_ROOT
export FINANCE_WORKSPACE=/path/to/finance-workspace
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

每一步都有自己的执行 ID。最后一步发布回测账户。回到 [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/studio.md)，选择 `example` 批次。A158 示例按收盘价模拟交易，计入简化费用和交易限制。

## 开发插件

先写[一个任务](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/plugins.md)，再按[展示协议](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/task-protocol.md)上报进度或发布结果。插件提供五个完整的离线阶段后，宿主会生成组合研究命令。

## 文档

| 目标 | 继续阅读 |
| --- | --- |
| 快速开始 | [安装与启动](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/quickstart.md) · [读懂 Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/studio.md) |
| 研究流程 | [行情输入](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/tushare.md) · [A158 五步](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/workflow.md) · [核对回测](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/backtest.md) |
| 运行手册 | [查询接口](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/queries.md) · [工作区与调度](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/studio-components.md) · [排障](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/troubleshooting.md) |
| 工作原理 | [应用与任务](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/architecture.md) · [展示协议](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/task-protocol.md) |

## 开发与验证

源码安装后，按[代码导航](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/zh/code-layout.md)定位实现。[文档站](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md)和 [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md) 独立构建。

```sh
ruff check axonx tests
python -m pytest -q
python -m pip wheel --no-deps --wheel-dir dist .
```
