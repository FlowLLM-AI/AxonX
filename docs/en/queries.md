# Query Studio from a client

## Connect

In your client terminal, export the same `AXONX_TOKEN` you used to [start Studio](quickstart.md). The browser uses HTTP Basic with user `studio`. CLI and HTTP clients use the same service token. Anyone with this token can invoke all exposed Jobs. Keep the token out of URLs, scripts and screenshots. An explicit `--url` takes precedence over `AXONX_URL`.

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

## HTTP example

```sh
curl -fsS "$AXONX_URL/jobs/list_studio_options" \
  -H "Authorization: Bearer $AXONX_TOKEN" \
  -H "Content-Type: application/json" -d '{}'
```

To read one account without copying IDs, run the following from a local Python environment that can read the same workspace. The embedded app does not connect to the HTTP server.

```python
import asyncio
from axonx import AxonXApp


async def read_account():
    async with AxonXApp(workspace={"root": "./.axonx/research"}) as app:
        catalog = (await app.call("list_studio_options")).answer
        for entry in catalog:
            if entry["view"] == "backtest" and entry["choices"]:
                result = await app.call(
                    "get_studio_data",
                    view=entry["view"],
                    version=entry["version"],
                    choice_id=entry["choices"][0]["id"],
                )
                print(result.answer["daily"][-1])
                return
        print("No published backtest")


asyncio.run(read_account())
```
