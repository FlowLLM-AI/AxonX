# Studio 查询与定时调度

## 配置与工作区

按[安装指南](quickstart.md)设置 `AXONX_TOKEN`。重启前先停止占用 8081 端口的服务。

默认使用 [default.yaml](../../axonx/builtin/config/default.yaml)。这份配置继承 [studio.yaml](../../axonx/builtin/config/studio.yaml) 并选择 A158。运行 `axonx start config=studio workspace.root=./.axonx/research` 可单独提供查询。要叠加部署设置，使用 `axonx start config=studio,./site.yaml`。下例把 `site.yaml` 放在启动目录。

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

读取器默认只查看当前工作区。上例还明确允许读取同一父目录下的 `archive`。`workspace.root` 相对于启动目录解析。`additional_workspaces` 和 `workspace.market_root` 的相对路径以工作区为基准，绝对路径直接使用。额外授权只影响查询，任务继续写入当前工作区。查询请求无法指定文件系统路径。行情目录的选择顺序见[行情快照](tushare.md)。

手动任务单独运行，需明确传入相同的工作区和站点配置。可先执行 `axonx task config=default,./site.yaml help name=a158_research` 检查 A158 命令。

## 四个查询

[从终端到明细](queries.md)给出了 CLI、HTTP 和嵌入式应用的可运行示例。

[Studio](../../studio/README.md) 与 HTTP 客户端调用 `POST /jobs/{name}`。浏览器使用 Basic 登录。HTTP 客户端用 `Authorization: Bearer <token>` 发送同一个 `AXONX_TOKEN`。查询返回的筛选项与组合示例见[展示协议](task-protocol.md#三个页面怎样共用)。

| Job | 数据来源 |
| --- | --- |
| `list_task_runs` | 授权工作区的执行记录。按更新时间分页。可按任务、策略、触发方式筛选，传 `include_reports: true` 展开阶段报告 |
| `list_schedules` | 当前服务的时间表、最近检查和已提交的任务 ID |
| `list_studio_options` | 已正式发布的视图、版本、筛选维度与有效组合 |
| `get_studio_data` | 取同一条目的 `view`、`version`，将 `choices[i].id` 作为 `choice_id` 查明细。可指定 `day` |

## 内部定时检查

A158 只提供离线任务。下面在 [Daily 插件](../../axonx/plugins/daily/plugin.yaml)上配置一个盘中检查。示例还需要一个 `demo` 插件，提供阶段为 `online` 的 `demo_forecast` 任务。[PlannerSettings](../../axonx/plugins/daily/schema/planner.py) 校验启用的模型和时点、资源预算与晚间窗口。

```yaml
plugins:
  - daily
  - demo

components:
  daily_planner:
    default:
      backend: local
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
      - backend: daily_clock_step
        settings:
          mode: live

schedules:
  market:
    job: forecast
    cron: "* 10 * * 1-5"
    timezone: Asia/Shanghai
```

生成计划时，AxonXApp 会对已启用 Job 的各个 Step 调用其声明的类方法 `validate_deployment(settings, *, registry, mode)`。自定义时钟继承基类的检查，注册名可以自行选择。

- [DailyClockStep](../../axonx/plugins/daily/steps/clock.py) 根据阶段匹配实际已启用的 Task。`live` 需要一个 `online` 实现，`close` 需要各一个 `compare`、`nightly` 实现。缺失或冲突会在服务启动前报告。两个检查可使用同一 `lock_group` 串行运行。
- [计划器](../../axonx/plugins/daily/components/daily_planner/local.py) 检查交易日、行情分区和时点窗口。盘中只考虑启用的批次。晚间从已发布的盘中结果出发，对比完成后才能继续。部署用 `close_start`、`close_end` 和 `nightly_after` 声明检查时间。
- 每轮从 `capacity` 扣除守护进程管理的未结束任务和本轮选中的任务。同一时间表中已经受理且参数一致的任务只扣一次，包括 Worker 重启后的首次检查。未单独配置的任务按一个 CPU、零个 GPU 计。资源不足时本轮跳过，无队列和任务 ID。下次重新检查。容量是部署预算，未跟踪的进程和手动任务需预留资源。
- 只有选中的任务才提交到守护进程，框架把返回的 ID 记入 `last_run.task_ids`。内部 Job 不向外暴露，页面查询不会触发训练或调度。
