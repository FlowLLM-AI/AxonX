# 查询 Studio

[English](../en/queries.md)

Studio 使用服务令牌。[查询步骤](../../axonx/plugins/studio/steps/queries.py) 支持 HTTP、CLI 和 MCP。`list_schedules` 查询本服务计划，`list_task_runs` 查看执行，`list_studio_options` 获取已发布视图。

## 详情

单个任务用 `include_reports=true` 展开报告。字段查询可指定 `group`、`representation`、`field_offset` 和 `search`。`list_accounts` 先筛选排序再分页。把生产任务名、任务 ID、视图和组合 ID 交给 `get_studio_data`。`section=curve` 读取曲线，`section=detail` 可指定交易日查看持仓和订单。

```sh
axonx list_task_runs plugin=a158 limit=7
axonx list_accounts limit=20 sort=gain
axonx list_studio_options
```
