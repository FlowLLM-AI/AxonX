# Workspaces and scheduling

## Pick a preset

Set `AXONX_TOKEN` as in the [installation guide](quickstart.md). Stop any service already using port 8081 before restarting.

[default.yaml](../../axonx/builtin/config/default.yaml) extends [studio.yaml](../../axonx/builtin/config/studio.yaml) and selects A158. Use `axonx start config=studio workspace.root=./.axonx/research` to read existing results without selecting a strategy. To layer a local site config, save the following as `site.yaml` and run `axonx start config=studio,./site.yaml`.

```yaml
workspace:
  root: ./.axonx/research
  market_root: ../market/tushare

components:
  studio_reader:
    default:
      settings:
        additional_workspaces:
          - ../archive
```

A relative `workspace.root` resolves from the launch directory. Relative paths in `workspace.market_root` and the reader's `additional_workspaces` resolve from that workspace. This example grants read access to a sibling archive. Tasks still write to the primary workspace. A query cannot supply a filesystem path. See [market path precedence](tushare.md).

A manual task runs in a separate process. Give it the same workspace and site settings explicitly. To inspect the A158 command, run `axonx task config=default,./site.yaml help name=a158_research`.

## Read the four Jobs

The [query guide](queries.md) covers CLI, HTTP and embedded calls. The reader can combine execution records and published results from allowed workspaces. Schedule status always belongs to the running service.

## Understand an internal schedule

A158 only provides offline tasks. The following sketch needs a separate plugin named `demo` with a planner backend and an online task. Its settings depend on that plugin's schema.

```yaml
plugins:
  - demo

components:
  daily_planner:
    default:
      backend: demo
      settings:
        capacity:
          cpu: 4
          gpu: 1
        resources:
          demo_forecast:
            cpu: 2
            gpu: 1
        models:
          - family: ridge
            batch: spring
            slots:
              - "1030"
        signal_minutes: 5

jobs:
  forecast:
    expose: false
    lock_group: daily
    steps:
      - backend: daily_clock
        settings:
          mode: live

schedules:
  market:
    job: forecast
    cron: "* 10 * * 1-5"
    timezone: Asia/Shanghai
```

[Clock](../../axonx/core/steps/clock.py) matches the requested mode to registered stages. Live mode needs one `online` implementation. Close mode needs one `compare` and one `nightly` implementation. The planner checks market readiness and time windows before submission. Scheduled work needs a managed service.

[Resource checks](../../axonx/core/components/schedule/local.py) count active managed tasks and work selected in the current tick. Insufficient capacity skips that submission until a later check. There is no queued ID for skipped work. Budget for independent CLI processes separately. See [the scheduling tests](../../tests/test_schedule.py).
