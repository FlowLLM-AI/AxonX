# 调用 Studio 查询接口

## 连接服务

先在客户端终端导出与[启动 Studio](quickstart.md) 时相同的 `AXONX_TOKEN`。浏览器用 `studio` 用户通过 HTTP Basic 登录。CLI 和 HTTP 客户端使用同一服务令牌。持有者可调用全部开放的 Job。令牌不要写入网址、脚本或截图。显式传入的 `--url` 优先于 `AXONX_URL`。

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

## HTTP 示例

```sh
curl -fsS "$AXONX_URL/jobs/list_studio_options" \
  -H "Authorization: Bearer $AXONX_TOKEN" \
  -H "Content-Type: application/json" -d '{}'
```

要避免手动抄写 ID，可在能读取相同工作区的本地 Python 环境执行下例。嵌入式应用直接读取文件，不会访问 HTTP 服务。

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
