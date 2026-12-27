# Install and start Studio

Use Python 3.12+ on Linux or macOS. On Windows, run the commands in WSL. Pick one installation method in a fresh virtual environment. Start with an empty workspace to check Studio without any market data.

## Install with pip

```sh
python -m pip install "axonx>=0.4,<0.5"
python -m pip show axonx
```

The wheel includes the browser assets and the A158 plugin. You can skip Node.js.

## Install from source

Install Node.js 22.13+ and npm. Build Studio before installing Python packages so the assets are in `axonx/static/`. The development extra installs the test tools.

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
python -m pip install -e ".[dev]"
```

Both routes install `reme-ai[core]` and `finance-mcp`. Their exact constraints live in [pyproject.toml](../../pyproject.toml).

## Set up both terminals

Open two terminals in the same directory and activate the same Python environment. Run this line once in **each terminal** and enter the same private token at both prompts.

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

## Terminal 1 · Start Studio

```sh
axonx start workspace.root=./.axonx/research
```

At [localhost](http://127.0.0.1:8081/) sign in as `studio` with the token as your password. The default preset loads A158. For a reader without a strategy, start with `config=studio` instead. Leave the service running.

## Terminal 2 · Check the connection

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

Wait for `"ready": true`. A new directory returns `[]` twice. If you already have a workspace, use its absolute path in terminal 1. The client URL selects the service, not the data directory.

Continue to [reading Studio](studio.md) or [run an experiment](workflow.md). Stop the foreground service with Ctrl+C when done.
