<h1 align="center"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></h1>

<p align="center">
  <strong>From a market snapshot to a reproducible backtest</strong>
</p>

<p align="center">
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md">English</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md">简体中文</a> ·
  <a href="https://flowllm-ai.github.io/AxonX/en/">Documentation</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE">Apache 2.0</a>
</p>

## 💡 What is AxonX?

A backtest produced a promising curve. Which market snapshot, model and stock ranking generated it?

**AxonX** runs quantitative research with local tasks. Each stage saves its inputs, reports and artifacts in a workspace. Open the **read-only Studio** to trace a published account back to the run that produced it. The included A158 strategy computes 158 features, trains LightGBM and ranks stocks for a backtest.

![The five A158 tasks write separate records. Studio reads the published backtest.](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## ✨ Why use AxonX?

| Research question | What to do in AxonX |
| --- | --- |
| What changed between runs? | Compare holdings, orders and net value in Studio, then follow execution IDs to the saved inputs. |
| What happens if I hold 20 stocks instead of 10? | Keep the batch and model fixed. Reuse the saved ranking and rerun only the backtest with a different `tops` list. |
| Can I use my own strategy? | Register a task and report a curve or table through the same interface as A158. Studio can display it without a custom page. |

## 🚀 Quick start

Use Python 3.12+ on Linux or macOS, or WSL on Windows. You can start Studio and check the connection without market data.

### 1. Install AxonX

Choose one method in terminal A.

**Install from PyPI**

The wheel includes Studio.

```sh
pip install axonx
```

**Install from source**

This path also needs Node.js 22.13+ and npm. Run the remaining commands from the repository root.

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

### 2. Start Studio

Open two terminals in the same directory and activate the same Python environment. Run this line once in **each terminal** and enter the same private token at both prompts.

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

**Terminal A** · Start the service and leave it running.

```sh
axonx start workspace.root=./.axonx/research
```

Open [Studio](http://127.0.0.1:8081/). Sign in as `studio` with your token as the password. Starting the service does not run training.

### 3. Verify the service in terminal B

Look for `"ready": true` and, in a new workspace, two empty lists.

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

When you finish exploring, run `axonx daemon stop workspace.root=./.axonx/research` in the launch directory.

## 🔬 Run an experiment

### Try A158 with synthetic data

After installing from source, run this command in the repository root.

```sh
python -m pytest tests/test_a158.py::test_research -q
```

Look for `1 passed`. The test builds a temporary market, executes all five stages and verifies 25 daily observations. It leaves your Studio workspace unchanged.

### Use a market snapshot

Point `AXON_MARKET_ROOT` directly to the market directory. Check [the seven input tables](https://flowllm-ai.github.io/AxonX/en/research/tushare) first. Use the same working directory as terminal A.

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

Each stage gets a separate ID. The last stage publishes the backtest. Open [Studio](https://flowllm-ai.github.io/AxonX/en/getting-started/studio) and choose the `example` batch. A158 illustrates a simplified close-price simulation with fees and trading constraints.

## Develop a plugin

`AxonXApp` loads plugins from configuration. The default selects `studio` for queries and `a158` for research tasks. Use `config=studio` to browse results alone. Deployments can select `daily` to schedule their own tasks.

Start with [one task](https://flowllm-ai.github.io/AxonX/en/plugins/management). Follow the [task protocol](https://flowllm-ai.github.io/AxonX/en/reference/task-contracts) to publish reports or results. To run all five stages with one command, register a parent task that passes the plan to each stage in the same process.

## Documentation

| Goal | Read |
| --- | --- |
| Get started | [Install](https://flowllm-ai.github.io/AxonX/en/getting-started/quickstart) · [Studio](https://flowllm-ai.github.io/AxonX/en/getting-started/studio) |
| Research | [Inputs](https://flowllm-ai.github.io/AxonX/en/research/tushare) · [Run A158](https://flowllm-ai.github.io/AxonX/en/research/workflow) · [Check the account](https://flowllm-ai.github.io/AxonX/en/research/backtest) |
| Operate | [Queries](https://flowllm-ai.github.io/AxonX/en/guides/overview) · [Configuration](https://flowllm-ai.github.io/AxonX/en/guides/deployment) · [Troubleshooting](https://flowllm-ai.github.io/AxonX/en/guides/operations) |
| Understand | [Architecture](https://flowllm-ai.github.io/AxonX/en/concepts/architecture) · [Protocol](https://flowllm-ai.github.io/AxonX/en/reference/task-contracts) |
| Developers | [Write a plugin](https://flowllm-ai.github.io/AxonX/en/plugins/management) · [Code map](https://flowllm-ai.github.io/AxonX/en/dev_guide)

## Development checks

After the source install, use the [code map](https://flowllm-ai.github.io/AxonX/en/dev_guide) to find the owner of each behavior. Build the [documentation site](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md) separately from [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md).

```sh
ruff check axonx tests
python -m pytest -q
pip wheel --no-deps --wheel-dir dist .
```
