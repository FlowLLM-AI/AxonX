# Query Studio from a client

[中文](../zh/queries.md)

## Connect

Keep the `AXONX_TOKEN` from terminal 2 in the [startup guide](quickstart.md). The browser uses HTTP Basic with user `studio`. CLI and HTTP clients use the same token. Anyone with it can invoke all exposed Jobs. Keep the token out of URLs, scripts and screenshots. An explicit `--url` takes precedence over `AXONX_URL`.

```sh
export AXONX_URL=http://127.0.0.1:8081
axonx list_task_runs limit=5 include_reports=true
axonx list_schedules
axonx list_studio_options
```

## Trace a result

| Job | Inspect |
| --- | --- |
| [list_task_runs](../../axonx/plugins/studio/steps/queries.py) | Execution ID, status and optional stage reports. Use `offset` and `limit` (1–100, default 30). |
| [list_schedules](../../axonx/plugins/studio/plugin.yaml) | The framework’s `schedule_status_step` reads this service’s schedules and submitted IDs. |
| [list_studio_options](../../axonx/plugins/studio/steps/queries.py) | Published views, versions and valid choices. |
| [get_studio_data](../../axonx/plugins/studio/steps/queries.py) | Detail for one choice in that version. |

Take `view`, `version` and `choices[i].id` from the same entry. Pass the last field as `choice_id`. When the list is empty, inspect the backtest run first. A training ID cannot substitute for a result version.

Page through the `sample` batch five records at a time. After one successful run, the first page contains all five stages and the second returns `[]`. Group the records by `parent_task_id` in the client. This field is only available in the response.

```sh
axonx list_task_runs batch=sample limit=5 offset=0
axonx list_task_runs batch=sample limit=5 offset=5
```

## HTTP example

```sh
curl -fsS "$AXONX_URL/jobs/list_studio_options" \
  -H "Authorization: Bearer $AXONX_TOKEN" \
  -H "Content-Type: application/json" -d '{}'
```

HTTP wraps the catalog in `answer`. The CLI prints the array directly. Use a complete `protocol_version=1` entry. Other versions may expose only a protocol number.

## Read an account from disk

Run this from the directory used for the [synthetic experiment](workflow.md). The embedded app reads local files and checks the closing value of the first available backtest choice.

```python
import asyncio
from axonx import AxonXApp


async def read_account():
    async with AxonXApp(workspace={"root": "./.axonx/research"}) as app:
        catalog = await app.call("list_studio_options")
        if not catalog.success:
            raise RuntimeError(catalog.metadata["error"])
        for entry in catalog.answer:
            if entry.get("view") == "backtest" and entry.get("choices"):
                result = await app.call(
                    "get_studio_data",
                    view=entry["view"],
                    version=entry["version"],
                    choice_id=entry["choices"][0]["id"],
                )
                if not result.success:
                    raise RuntimeError(result.metadata["error"])
                print(entry["version"], entry["choices"][0]["id"])
                print(result.answer["daily"][-1])
                return
        print("No published backtest")


asyncio.run(read_account())
```

For a backtest, [`day`](../../axonx/core/result/local.py) selects the `positions` and `orders` for that date. It defaults to the last session. `daily` still contains the entire curve, so match `trade_date` to inspect an earlier value.

For the first synthetic session, paste the two IDs printed above at the prompts. Preserve the double quotes around the date. A bare `day=20240429` becomes a number and fails with `day string_type`.

```sh
printf 'Version > '
read -r version
printf 'Choice ID > '
read -r choice
axonx get_studio_data view=backtest "version=$version" "choice_id=$choice" 'day="20240429"'
```
