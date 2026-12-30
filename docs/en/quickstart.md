# Install and start Studio

[中文](../zh/quickstart.md)

Use Python 3.12+ on Linux or macOS. On Windows, run the commands in WSL. Use the source installation for this Studio walkthrough. You can start with an empty workspace and no market data.

## Install from PyPI

```sh
pip install axonx
axonx --help
```

These commands let you explore the published CLI. For the Studio commands below, use a separate virtual environment and install from source.

## Install from source

Install Node.js 22.13+ and npm. Build Studio before installing Python packages so the assets are in `axonx/static/`. The development extra installs the test tools.

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

The source install includes `reme-app` and `finance-mcp`. See the dependency constraints in [pyproject.toml](../../pyproject.toml).

## Set up both terminals

Use terminal 1 for the service and terminal 2 for requests. Open both in the same directory and activate the environment where you installed AxonX. Each shell has its own environment. Run the following line in both terminals and enter the same private token.

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

## Terminal 1 · Start Studio

```sh
axonx start workspace.root=./.axonx/research
```

At [localhost](http://127.0.0.1:8081/) sign in as `studio` with the token as your password. The default preset selects Studio and A158. For a reader without a strategy, start with `config=studio` instead. Leave the service running.

## Terminal 2 · Check the connection

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

| Observation | What to check |
| --- | --- |
| `health_check` returns `"ready": true` | The service is ready. A 401 means you should check that this terminal uses the same `AXONX_TOKEN` as the service. |
| Both lists return `[]` | This is normal in a new workspace. If you expected data, check `workspace.root` in terminal 1 and restart with an absolute path if needed. |
| Runs exist but the options list is empty | No published view is available yet. Check the backtest status and report in the [query guide](queries.md). |

`--url` selects a service. The process that started it determines which workspace it reads.

Leave terminal 1 running. In terminal 2, [run A158 with synthetic quotes](workflow.md), then refresh Studio for your first curve. If you already have results, [inspect an account](studio.md). Stop the server with Ctrl+C in terminal 1.

## Docker

Run Docker Compose from the repository root. The container builds Studio and starts `config=studio`. It reads existing results without starting a strategy or training a model.

Set a private `AXONX_TOKEN` in the root `.env` as shown in [example.env](../../example.env). The directory below can be empty or contain results from the [synthetic backtest](workflow.md).

```sh
mkdir -p .axonx/research/tasks
docker compose up --build --wait
docker compose exec axonx axonx list_task_runs
```

Open [Studio](http://127.0.0.1:8081/) and sign in as `studio` with the token as your password. An empty directory returns `[]`. For other results, set `AXONX_TASKS_DIR` in `.env` to the absolute path of an existing `tasks/` directory and rerun `docker compose up --wait`. The mount is read-only. The container user must be able to read the files.

[docker-compose.yml](../../docker-compose.yml) publishes only on `127.0.0.1:8081`. If the port is busy, change `AXONX_PUBLISHED_PORT` in `.env`. Host clients use that port in `AXONX_URL` and the same `AXONX_TOKEN` as the service. In the original shell, run `docker compose down` to stop the service and keep the data.
