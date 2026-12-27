<h1 align="center"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></h1>

<p align="center">
  <strong>From a market snapshot to a reproducible backtest</strong>
</p>

<p align="center">
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md">English</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md">简体中文</a> ·
  <a href="https://flowllm-ai.github.io/AxonX/en/">Documentation</a> · <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE">Apache 2.0</a>
</p>

AxonX runs quantitative research as a series of local tasks. Each execution keeps its inputs, reports and artifacts in a workspace. Open the **read-only Studio** to inspect progress, compare published accounts or trace a result back to the run that produced it.

![The five A158 tasks write separate records. Studio reads the published backtest.](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## What can I try?

- **Inspect a run.** Start Studio without a data feed. A fresh workspace has an empty catalog. Run reports can appear before a result is ready.
- **Repeat a backtest.** The included A158 strategy reads a published market snapshot, computes 158 features and trains LightGBM. Change Top N to reuse the saved ranking.
- **Bring a strategy.** Register a task and report a curve or table. Studio renders the same report format across plugins.

## Start Studio

Use Python 3.12 or later. Pick **one** installation path.

**Install with pip.** The wheel includes Studio.

```sh
python -m pip install "axonx>=0.4,<0.5"
```

**Install from source.** This path also needs Node.js 22.13+ and npm. Run the remaining commands from the repository root.

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
python -m pip install -e ".[dev]"
```

**Terminal 1.** Set a private `AXONX_TOKEN` in both terminals, then start the service.

```sh
axonx start workspace.root=./.axonx/research
```

Open [Studio](http://127.0.0.1:8081/). Sign in as `studio` with your token as the password. Starting the service does not run training.

**Terminal 2.** Look for `"ready": true` and, in a new workspace, two empty lists.

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

## Run an experiment

**No market data?** With a source install, run `python -m pytest tests/test_a158.py::test_research -q`. The test builds a temporary market, executes all five stages and verifies 25 daily observations. It leaves your Studio workspace unchanged.

**With published partitions**, point `FINANCE_WORKSPACE` to the parent of `resource/tushare`. Check [the seven input tables](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/tushare.md) first. Use the same working directory as terminal 1.

```sh
unset AXON_MARKET_ROOT
export FINANCE_WORKSPACE=/path/to/finance-workspace
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

Each stage gets a separate ID. The last stage publishes the backtest. Open [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/studio.md) and choose the `example` batch. A158 illustrates a simplified close-price simulation with fees and trading constraints.

## Develop a plugin

Start with [one task](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/plugins.md). Follow the [task protocol](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/task-protocol.md) to publish reports or results. A plugin with all five offline stages gets a combined research command.

## Documentation

| Goal | Read |
| --- | --- |
| Get started | [Install](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/quickstart.md) · [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/studio.md) |
| Research | [Inputs](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/tushare.md) · [Run A158](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/workflow.md) · [Check the account](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/backtest.md) |
| Operate | [Queries](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/queries.md) · [Configuration](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/studio-components.md) · [Troubleshooting](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/troubleshooting.md) |
| Understand | [Architecture](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/architecture.md) · [Protocol](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/task-protocol.md) |

## Development checks

After the source install, use the [code map](https://github.com/FlowLLM-AI/AxonX/blob/main/docs/en/code-layout.md) to find the owner of each behavior. Build the [documentation site](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md) separately from [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md).

```sh
ruff check axonx tests
python -m pytest -q
python -m pip wheel --no-deps --wheel-dir dist .
```
