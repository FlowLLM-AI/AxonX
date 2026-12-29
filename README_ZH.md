<h1 align="center"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></h1>

<p align="center">
  <strong>从一份行情快照，复现一次回测</strong>
</p>

<p align="center">
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md">English</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md">简体中文</a> ·
  <a href="https://flowllm-ai.github.io/AxonX/zh/">在线文档</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE">Apache 2.0</a>
</p>

## 💡 AxonX 是什么？

看到一条回测净值曲线，怎样查清它用了哪份行情、哪个模型、哪一天的股票排名？

**AxonX** 把一次量化研究拆成一组本地任务，每个阶段都在工作区保存输入、报告和产物。打开**只读 Studio**，就能从一个已发布的账户查回生成它的那次执行。内置 A158 策略会计算 158 列特征，训练 LightGBM，生成股票排名并回测。

![A158 五个任务分别保留执行记录，回测发布后可在 Studio 查询。](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## ✨ 为什么用 AxonX？

| 研究时想知道什么 | 怎样验证 |
| --- | --- |
| 两次回测从哪里开始不同？ | 在 Studio 比较持仓、订单和净值，再按执行 ID 回查各阶段的输入。 |
| 持股数量从 10 只改到 20 只会怎样？ | 保持批次与模型不变，复用已保存的排名，修改 `tops` 后只重跑回测。 |
| 能接入自己的策略吗？ | 注册任务，按 A158 使用的接口上报曲线或表格，Studio 就能展示。 |

## 🚀 快速开始

在 Linux 或 macOS 上准备 Python 3.12+。Windows 用户可在 WSL 中运行。没有行情也可以启动 Studio，验证连接。

### 1. 安装 AxonX

在终端 A 任选一种安装方式。

**从 PyPI 安装**

发布包已包含 Studio。

```sh
pip install axonx
```

**从源码安装**

另需 Node.js 22.13+ 和 npm，后续命令都在仓库根目录运行。

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

### 2. 启动 Studio

在同一目录打开两个终端，激活同一个 Python 环境。**两个终端各执行一次**以下命令，按提示输入相同的私密令牌。

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

**终端 A** · 启动服务并保持运行。

```sh
axonx start workspace.root=./.axonx/research
```

打开 [Studio](http://127.0.0.1:8081/)，用户名为 `studio`，密码是令牌的值。启动服务不会自动训练。

### 3. 在终端 B 验证连接

应看到 `"ready": true`，全新工作区的后两条命令分别返回 `[]`。

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

体验结束后，在启动目录执行 `axonx daemon stop workspace.root=./.axonx/research`。

## 🔬 运行一次研究

### 用合成行情试跑 A158

从源码安装后，在仓库根目录执行。

```sh
python -m pytest tests/test_a158.py::test_research -q
```

看到 `1 passed` 表示验证通过。测试会生成临时行情，执行五步研究并核对 25 条每日记录。测试产物不会出现在上面的 Studio 工作区。

### 用自己的行情快照

先核对[七张输入表](https://flowllm-ai.github.io/AxonX/zh/research/tushare)。将 `AXON_MARKET_ROOT` 直接指向行情目录，在与终端 A 相同的目录下执行。

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

每一步都有自己的执行 ID。最后一步发布回测账户。回到 [Studio](https://flowllm-ai.github.io/AxonX/zh/getting-started/studio)，选择 `example` 批次。A158 示例按收盘价模拟交易，计入简化费用和交易限制。

## 开发插件

`AxonXApp` 按配置加载插件。默认的 `studio` 提供只读查询，`a158` 提供示例研究任务。只看结果时用 `config=studio`。需要按时间提交任务的部署可以选择 `daily`。

先写[一个任务](https://flowllm-ai.github.io/AxonX/zh/plugins/management)，再按[展示协议](https://flowllm-ai.github.io/AxonX/zh/reference/task-contracts)上报进度或发布结果。如需用一条命令跑完研究，注册一个父任务，在同一进程中把研究计划依次传给五个阶段。

## 文档

| 目标 | 继续阅读 |
| --- | --- |
| 快速开始 | [安装与启动](https://flowllm-ai.github.io/AxonX/zh/getting-started/quickstart) · [读懂 Studio](https://flowllm-ai.github.io/AxonX/zh/getting-started/studio) |
| 研究流程 | [行情输入](https://flowllm-ai.github.io/AxonX/zh/research/tushare) · [A158 五步](https://flowllm-ai.github.io/AxonX/zh/research/workflow) · [核对回测](https://flowllm-ai.github.io/AxonX/zh/research/backtest) |
| 运行手册 | [查询接口](https://flowllm-ai.github.io/AxonX/zh/guides/overview) · [工作区与调度](https://flowllm-ai.github.io/AxonX/zh/guides/deployment) · [排障](https://flowllm-ai.github.io/AxonX/zh/guides/operations) |
| 工作原理 | [应用与任务](https://flowllm-ai.github.io/AxonX/zh/concepts/architecture) · [展示协议](https://flowllm-ai.github.io/AxonX/zh/reference/task-contracts) |
| 开发者 | [编写插件](https://flowllm-ai.github.io/AxonX/zh/plugins/management) · [代码导航](https://flowllm-ai.github.io/AxonX/zh/dev_guide)

## 开发与验证

源码安装后，按[代码导航](https://flowllm-ai.github.io/AxonX/zh/dev_guide)定位实现。[文档站](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md)和 [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md) 独立构建。

```sh
ruff check axonx tests
python -m pytest -q
pip wheel --no-deps --wheel-dir dist .
```
