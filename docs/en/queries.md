# Query Studio

[中文](../zh/queries.md)

Studio uses the configured service token. [Query steps](../../axonx/plugins/studio/steps/queries.py) support HTTP, CLI and MCP. Use `list_schedules` for the local service, `list_task_runs` for executions and `list_studio_options` for published views.

## Detail

Use `include_reports=true` for a single task, with `group`, `representation`, `field_offset` and `search` for fields. `list_accounts` sorts the filtered set before pagination. Pass the producing task name, ID, view and choice ID to `get_studio_data`. Choose `section=curve` for equity or `section=detail` with an optional trading day for positions and orders.

```sh
axonx list_task_runs plugin=a158 limit=7
axonx list_accounts limit=20 sort=gain
axonx list_studio_options
```
