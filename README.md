<h1 align="center">
  <a href="https://flowllm-ai.github.io/AxonX/en/"><img src="https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/studio/public/axonx-logo.svg" alt="AxonX" width="280"></a>
</h1>

<p align="center">
  <a href="https://flowllm-ai.github.io/AxonX/en/getting-started/quickstart"><img src="https://img.shields.io/badge/Python-3.12%2B-2577bd?logo=python&amp;style=flat-square&amp;logoColor=white" alt="Python 3.12+"></a>
  <a href="https://pypi.org/project/axonx/"><img src="https://img.shields.io/pypi/v/axonx?logo=pypi&amp;style=flat-square&amp;logoColor=white" alt="PyPI version"></a>
  <a href="https://pypi.org/project/axonx/"><img src="https://img.shields.io/pypi/dm/axonx?label=&amp;logo=pypi&amp;style=flat-square&amp;logoColor=white" alt="Monthly downloads"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/graphs/commit-activity"><img src="https://img.shields.io/github/commit-activity/m/FlowLLM-AI/AxonX?logo=github&amp;style=flat-square&amp;logoColor=white" alt="GitHub monthly commits"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE"><img src="https://img.shields.io/badge/-Apache--2.0-2577bd?logo=apache&amp;style=flat-square&amp;logoColor=white" alt="Apache 2.0"></a>
  <br>
  <a href="https://flowllm-ai.github.io/AxonX/en/research/workflow"><img src="https://img.shields.io/badge/-A158_Backtest-6753d5?logo=python&amp;style=flat-square&amp;logoColor=white" alt="A158 backtest"></a>
  <a href="https://flowllm-ai.github.io/AxonX/en/getting-started/studio"><img src="https://img.shields.io/badge/-Studio-1674bd?logo=react&amp;style=flat-square&amp;logoColor=white" alt="Studio"></a>
  <a href="https://flowllm-ai.github.io/AxonX/en/"><img src="https://img.shields.io/badge/-Docs-00877d?logo=readthedocs&amp;style=flat-square&amp;logoColor=white" alt="Documentation"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README.md"><img src="https://img.shields.io/badge/-English-2577bd?logo=googletranslate&amp;style=flat-square&amp;logoColor=white" alt="English"></a>
  <a href="https://github.com/FlowLLM-AI/AxonX/blob/main/README_ZH.md"><img src="https://img.shields.io/badge/-Simplified_Chinese-df8014?logo=googletranslate&amp;style=flat-square&amp;logoColor=white" alt="简体中文"></a>
</p>

<p align="center">
  <strong>From a market snapshot to a reproducible backtest</strong>
</p>

## 💡 What is AxonX?

Your backtest changed after you raised the portfolio size from 5 stocks to 20. Did you also change the model? **AxonX** saves the ranking so you can vary the number of holdings while keeping the inputs fixed.

- **[A158](https://flowllm-ai.github.io/AxonX/en/research/workflow)** turns a local market snapshot into 158 features, a LightGBM model, stock rankings and backtest accounts.
- **[Studio](https://flowllm-ai.github.io/AxonX/en/getting-started/studio)** lets you inspect holdings, orders and net value in a read-only browser and trace the result back to the tasks that produced it.

![The five A158 tasks write separate records. Studio reads the published backtest.](https://raw.githubusercontent.com/FlowLLM-AI/AxonX/main/docs/figure/axonx-research.svg)

## ✨ Why use AxonX?

| Research question | What you can check |
| --- | --- |
| What did the model know on the cutoff date? | Inspect the dates and training report for the run. Training uses labels available before the cutoff. |
| Can I compare portfolio sizes without retraining? | Use the same ranking for several Top N choices in one backtest. |
| Which run produced this curve? | Match the published version to the backtest and follow its parent ID to the other four tasks. |
| Can Studio display my own strategy? | [Register a task](https://flowllm-ai.github.io/AxonX/en/plugins/management) and publish a report or account using the [same protocol](https://flowllm-ai.github.io/AxonX/en/reference/task-contracts). |

## 📰 Latest updates

- **2026-12-30** · [Studio, Daily and A158 are separate plugins](https://github.com/FlowLLM-AI/AxonX/commit/e00fdf7103318df5d1aa2b5d8aeb5cd7616a4ee3). The default app loads Studio and A158. Use `config=studio` to browse existing results on their own.

## 🚀 Quick start

Use Python 3.12+ on Linux, macOS or WSL. The example runs locally with synthetic data.

### 1. Install AxonX

**Install from PyPI**

To explore the published CLI, run the following commands in a fresh environment.

```sh
pip install axonx
axonx --help
```

**Install from source**

Use this route for Studio and the example below. You need a fresh Python environment, Node.js 22.13+ and npm. Build the web assets before installing the Python package.

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

To browse existing results, start read-only Studio with [Docker Compose](https://flowllm-ai.github.io/AxonX/en/getting-started/quickstart#docker).

### 2. Start Studio

Open two terminals in the repository root with the same Python environment active. Run this line in **both terminals** and enter the same private token.

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

In **terminal A**, start the service and leave it running.

```sh
axonx start workspace.root=./.axonx/research
```

### 3. Verify the connection

In **terminal B**, check that the response includes `"ready": true`.

```sh
axonx health_check --url http://127.0.0.1:8081
```

Open [Studio](http://127.0.0.1:8081/) and sign in as `studio` with your token as the password. A new workspace has no accounts yet. Starting Studio alone does not train a model.

### 5-minute demo · Compare 5 and 20 holdings

**1. Generate 24 synthetic stocks and run A158.** In terminal B, run this once with a fresh `.axonx/sample` directory. The [generator](https://github.com/FlowLLM-AI/AxonX/blob/main/tests/test_a158.py) prints the first date, cutoff and final date, `20240101 20240429 20240531`.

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

**2. Find the published version.** Look for five entries in `result` with the same `parent_task_id`. The final entry should have `status` set to `succeeded`. Keep its `version` to identify this backtest.

**3. Compare accounts.** Refresh Studio. Select `A158`, `sample`, `15:00` and the full date range. Keep the stock pool fixed, switch from Top 5 to Top 20 and inspect the holdings on the same day. Two pools and three portfolio sizes give you **six accounts with 25 sessions each**.

## 🔌 Check a run with an agent

First, confirm what a client can read in terminal B.

```sh
axonx list_task_runs batch=sample limit=5 --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

Connect an MCP client to `http://127.0.0.1:8081/mcp`. Use the value of `AXONX_TOKEN` as its bearer token. Keep it out of the prompt. Try asking your agent the following question.

> Which five tasks belong to the sample run? List their statuses, then check that the published version matches the backtest. Which portfolio sizes can I inspect in each pool?

To inspect one account with `get_studio_data`, take `view`, `version` and the choice ID from the same [catalog entry](https://flowllm-ai.github.io/AxonX/en/guides/overview). Stop the service with Ctrl+C in terminal A when finished.

## 🧠 How does AxonX work?

Each stage has its own execution ID. Follow the artifacts from a market snapshot to an account.

| Stage | Output | What to inspect |
| --- | --- | --- |
| [Prepare](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/etl.py) | `features.parquet`, `quotes.parquet`, `columns.json` | Feature columns and the prices used for valuation |
| [Train](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/train.py) | `model.txt` | The fitted model and its training period |
| [Predict](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/predict.py) | `scores.parquet` | Scores by date and stock |
| [Rank](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/portfolio.py) | `ranks.parquet` | Rankings for the full market and CSI 300 pools |
| [Backtest](https://github.com/FlowLLM-AI/AxonX/blob/main/axonx/plugins/a158/tasks/backtest.py) | Published accounts | Daily net value, holdings and orders |

To [change only Top N](https://flowllm-ai.github.io/AxonX/en/research/workflow), reuse the ranking and rerun `a158_backtest`. Include every size you want in the published result. Start a new batch for a different market snapshot, training period or model.

<details>
<summary>Use your own market snapshot</summary>

Check the [seven input tables](https://flowllm-ai.github.io/AxonX/en/research/tushare). Replace the path below and run the command from the same directory as Studio.

```sh
export AXON_MARKET_ROOT=/path/to/finance-workspace/resource/tushare
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

Open the `example` batch in Studio. Review the [close-price simulation, fees and trading constraints](https://flowllm-ai.github.io/AxonX/en/research/backtest) before interpreting the curve.

</details>

## 🤝 Community and contributing

[Open an issue](https://github.com/FlowLLM-AI/AxonX/issues) with a minimal synthetic example and the stage where the result diverged. To contribute a plugin, start with the [code map](https://flowllm-ai.github.io/AxonX/en/dev_guide). Build [Studio](https://github.com/FlowLLM-AI/AxonX/blob/main/studio/README.md) and the [documentation site](https://github.com/FlowLLM-AI/AxonX/blob/main/website/README.md) separately.

See the [contributing guide](https://github.com/FlowLLM-AI/AxonX/blob/main/CONTRIBUTING.md) for setup, tests and packaging.

## 📚 Documentation

| Goal | Read |
| --- | --- |
| Get started | [Install](https://flowllm-ai.github.io/AxonX/en/getting-started/quickstart) · [Studio](https://flowllm-ai.github.io/AxonX/en/getting-started/studio) |
| Research | [Run A158](https://flowllm-ai.github.io/AxonX/en/research/workflow) · [Market inputs](https://flowllm-ai.github.io/AxonX/en/research/tushare) · [Audit a backtest](https://flowllm-ai.github.io/AxonX/en/research/backtest) |
| Operate | [Queries](https://flowllm-ai.github.io/AxonX/en/guides/overview) · [Configuration](https://flowllm-ai.github.io/AxonX/en/guides/deployment) · [Troubleshooting](https://flowllm-ai.github.io/AxonX/en/guides/operations) |
| Understand | [Architecture](https://flowllm-ai.github.io/AxonX/en/concepts/architecture) · [Protocol](https://flowllm-ai.github.io/AxonX/en/reference/task-contracts) |
| Developers | [Write a plugin](https://flowllm-ai.github.io/AxonX/en/plugins/management) · [Code map](https://flowllm-ai.github.io/AxonX/en/dev_guide) |

## 👥 Contributors

Thanks to [everyone who contributes to AxonX](https://github.com/FlowLLM-AI/AxonX/graphs/contributors).

## ⚖️ License

[Apache License 2.0](https://github.com/FlowLLM-AI/AxonX/blob/main/LICENSE)
