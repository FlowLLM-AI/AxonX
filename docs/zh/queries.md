# 调用 Studio 查询接口

[English](../en/queries.md)

## 连接服务

在[启动 Studio](quickstart.md)的第二个终端中保留相同的 `AXONX_TOKEN`。浏览器用 `studio` 用户通过 HTTP Basic 登录。CLI 和 HTTP 客户端使用同一服务令牌。持有者可调用全部开放的 Job。令牌不要写入网址、脚本或截图。显式传入的 `--url` 优先于 `AXONX_URL`。

```sh
export AXONX_URL=http://127.0.0.1:8081
axonx list_task_runs limit=5 include_reports=true
axonx list_schedules
axonx list_studio_options
```

## 追踪一份结果

| Job | 读取内容 |
| --- | --- |
| [list_task_runs](../../axonx/plugins/studio/steps/queries.py) | 执行 ID、状态和可选的阶段报告。`offset` 和 `limit` 分页，后者范围 1–100，默认 30。 |
| [list_schedules](../../axonx/plugins/studio/plugin.yaml) | 框架的 `schedule_status_step` 读取本服务的时间表与提交的任务 ID。 |
| [list_studio_options](../../axonx/plugins/studio/steps/queries.py) | 已发布的视图、版本和有效组合。 |
| [get_studio_data](../../axonx/plugins/studio/steps/queries.py) | 某一版本内一个组合的明细。 |

从同一个目录条目读取 `view`、`version` 和 `choices[i].id`，最后一个值作为 `choice_id`。目录为空时，先看回测执行记录。训练任务 ID 不能代替结果版本。

按每页五条查询 `sample` 批次。首次成功运行后，第一页包含全部五个阶段，第二页返回 `[]`。多次运行后，在客户端按 `parent_task_id` 分组。这个字段只出现在返回值中。

```sh
axonx list_task_runs batch=sample limit=5 offset=0
axonx list_task_runs batch=sample limit=5 offset=5
```

## HTTP 示例

```sh
curl -fsS "$AXONX_URL/jobs/list_studio_options" \
  -H "Authorization: Bearer $AXONX_TOKEN" \
  -H "Content-Type: application/json" -d '{}'
```

HTTP 的 `answer` 字段包含目录，CLI 直接打印目录数组。选择 `protocol_version=1` 的完整条目。其他版本可能只返回协议号。

## 直接从本地工作区读账户

在[模拟研究](workflow.md)的启动目录中运行。嵌入式应用直接读取本机文件，用第一个可读回测组合核对期末净值。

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

指定 [`day`](../../axonx/core/result/local.py) 只切换回测的 `positions` 和 `orders`，`daily` 仍含完整曲线。未指定时读取最后一个交易日。查询其他日期时，按 `trade_date` 匹配净值。

把上例打印的两个 ID 粘到提示符后，以模拟账户首日为例。CLI 需要保留日期两侧的双引号。直接写 `day=20240429` 会被解析为数字，报 `day string_type`。

```sh
printf 'Version > '
read -r version
printf 'Choice ID > '
read -r choice
axonx get_studio_data view=backtest "version=$version" "choice_id=$choice" 'day="20240429"'
```
