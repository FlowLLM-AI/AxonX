# AxonX Task 与 Studio 展示协议

[English](../en/task-protocol.md)

**当前协议版本 1。** AxonX 定义协议，以 A158 和虚构的 Ridge 策略举例。在已有图表和筛选能力内，新增特征、模型或指标无需修改 Studio。

从[执行记录](../../axonx/core/schema/report.py)到[发布清单](../../axonx/core/schema/result.py)，下面给出可校验的字段和示例。服务权限及工作区范围见[检查读取范围](studio-components.md#检查读取范围)。

## 一个任务要提供什么

| 层次 | 谁负责 | 最少提供什么 | Studio 能展示什么 |
| --- | --- | --- | --- |
| 执行记录 | `axonx.BaseTask` 自动生成 | 任务名、执行 ID、状态、更新时间 | 哪个任务在运行、是否成功 |
| 阶段报告 | 具体 Task 按需上报 | 阶段名，另可附摘要和展示内容 | ETL 行数、训练进度、损失曲线等 |
| 正式结果 | 需要发布的 Task | 视图类型、结果版本、有效组合和通过校验的明细 | 离线回测、盘中排名、晚间差异 |

只做 ETL 的任务可以没有页面和模型。只做训练的任务可以有损失曲线而没有回测。继承 `axonx.BaseTask` 的任务写执行记录。研究父任务只负责串联，五个子任务各写一条记录。发布后才出现榜单或账户。UI 不根据类名、任务名或特征列数猜页面。

## 当前的任务继承关系

```text
reme_app.BaseTask
├── axonx.core.tasks.ResearchTask      依次调用子任务
│   └── a158_research                  A158 研究父任务
└── axonx.BaseTask                    执行记录、报告、发布
    ├── axonx.core.tasks.OfflineTask   批次锁、阶段先后、上游产物
    │   └── A158 的五个离线任务
    └── Example                        下文的进度报告示例
```

框架用 `input_model` 校验输入并同步调用 `execute(ctx)`。AxonX 管理记录与发布，具体任务继承 [BaseTask](../../axonx/core/tasks/base.py) 实现 `compute(self, ctx, args, run)`。参与[五步离线研究](architecture.md)的任务继承 [OfflineTask](../../axonx/core/tasks/offline.py) 实现 `execute_stage(self, ctx, args, run, info)`。长计算定期调用 `ctx.check_cancelled()`。

从 `axonx.core.tasks` 导入 `OfflineTask` 和 `ResearchTask`。在任务类的 `inputs(cls, config, paths)` 类方法中选取进程执行所需的部署参数。执行时从 `ctx.inputs` 读取。自定义计划器可继承 `axonx.plugins.daily.components.daily_planner` 的 `BaseDailyPlanner` 或 `LocalDailyPlanner`，在 `axonx.plugins.daily.schema.PlannerSettings` 上扩展设置。

执行记录中的 `task_name` 使用注册短名，例如 `a158_train`。各插件的任务名不能重复。`trigger` 为 `manual` 或 `scheduled`，后者同时记录调度来源。配置中的时间表使用短名 `intraday`，查询执行记录时用 `list_schedules` 返回的 `full_name`，例如 `axonx list_task_runs trigger=scheduled schedule_name=app.intraday`。

[研究父任务](../../axonx/core/tasks/research.py)通过 `ctx.run_task()` 调用各阶段。宿主在启动前解析行情目录，父任务与 ETL 通过 `ctx.inputs["market_root"]` 读取。子任务在记录中用 `parent_task_id` 标明父任务，直接运行阶段时省略该字段。

下面的任务只报告进度和曲线。把它保存为插件包中的 `tasks/example.py`，在 `plugin.yaml` 的 `backends` 中列出 `tasks.example`。任务基类从宿主导入。完整的离线策略示例见 [A158](../../axonx/plugins/a158/plugin.yaml)。

```python
from reme_app import register
from axonx import BaseTask


@register("example")
class Example(BaseTask):
    def compute(self, ctx, args, run):
        run.report("etl", rows=1200)
        run.report(
            "train",
            blocks=[
                {
                    "type": "line",
                    "key": "loss",
                    "label": "Training loss",
                    "x": [1, 2, 3],
                    "y": [0.42, 0.25, 0.21],
                }
            ],
        )
```

`run.report` 可以只传阶段名。关键字参数放进 `summary`，额外展示内容通过 `blocks` 描述。特征、权重等私有文件写到 `run.artifacts`。发布任务在 `run.directory` 构造 `Publication`，调用 `portfolio` 写账户后返回 `prepare()`，或直接返回 `rankings(...)`。后者的 `dimensions` 参数指定榜单分组列，例如 `("pool", "ema")`。基类负责校验和发布。没有正式结果时可返回空值。

`@register` 声明任务名。框架从 `TaskContext` 提供 `task_name`、`task_id`、`task_dir` 和 `schedule_name`。清单只列出直接声明实现的模块。只注册具体实现，公共基类不进入可执行任务列表。目录名取自已注册的任务名和执行 ID，不能由请求指定路径。

## 同一协议下的两种任务

以下是只读接口返回的示例，数值仅用于说明。为便于阅读，省略了框架的响应外层。执行记录的必填字段为 `task_name`、`task_id`、`status` 和 `updated`。基类还会写入协议版本和触发方式，模型默认值分别是 `1` 和 `manual`。

```json
{
  "protocol_version": 1,
  "task_name": "a158_backtest",
  "task_id": "run-a158-01",
  "trigger": "manual",
  "status": "running",
  "updated": "2026-12-18T15:10:00+08:00"
}
```

`list_task_runs` 默认只返回执行摘要。服务直接读取各任务的 `metadata.json`，先筛选、排序和分页。传 `include_reports: true` 时，仅从本次已读的文件内容展开当前页的阶段报告和展示块。这里展示一次研究进行到训练阶段时的记录。

```json
{
  "protocol_version": 1,
  "task_name": "ridge_train",
  "task_id": "run-ridge-01",
  "trigger": "manual",
  "status": "running",
  "updated": "2026-12-18T16:00:00+08:00",
  "strategy": "ridge", "batch": "spring", "slot": "1435",
  "reports": [
    {
      "stage": "train",
      "summary": {"seed_count": 8},
      "blocks": [
        {"type": "metric", "key": "valid_ic", "label": "验证集 IC", "value": 0.036},
        {"type": "line", "key": "loss", "label": "Training loss", "x": [1, 2, 3], "y": [0.34, 0.25, 0.21]},
        {"type": "table", "key": "members", "label": "种子表现",
         "columns": [{"key": "seed", "label": "种子"}, {"key": "ic", "label": "IC"}],
         "rows": [{"seed": 0, "ic": 0.035}, {"seed": 1, "ic": 0.037}]}
      ]
    }
  ]
}
```

- `task_name` 是注册名，`task_id` 只代表一次执行。`updated` 使用带时区的时间，`day` 用 `YYYYMMDD`，`slot` 用交易所当地时间 `HHMM`。
- AxonX 在任务开始时写入 `running`，结束时按结果写入 `succeeded`、`failed` 或 `cancelled`。强制终止后，记录可能停在 `running`。手动任务由 CLI 直接启动，需核对启动终端和本机进程。定时任务则在提交任务的机器上核对守护进程记录。
- `stage` 是执行中的步骤，如 `train`。`view` 是发布后的页面类型，如 `backtest`。研究任务可以有多个阶段，只发布一份回测。夜间任务也可以发布新的回测版本。
- `strategy` 是展示协议里的方案标识。A158 使用 `a158`。发布结果可另附 `strategy_label`，缺省时展示标识。同名标签通过标识区分。`batch`、`slot`、`day` 按业务需要提供。通用任务不用填股票池、EMA、模型、批次或交易时点。
- 每条阶段报告只有 `stage` 必填。`summary` 提供已知字段供通用页面汇总，`blocks` 描述额外展示内容。新增指标由任务给出稳定的键、名称、数值和可选单位。前端只按纯文本展示。不要在摘要或图表里放私有路径、原始异常或凭据。
- 折线图的 `label` 和 `unit` 会用于 SVG，请用英文名称和英文单位或通用符号。旧报告的中文名称和单位保留在卡片上，图内改用字段名和数值。

### 通用展示规则

| 类型 | 校验规则 | 缺失或不支持时 |
| --- | --- | --- |
| `metric` 指标 | 数值必须有限，文本按纯文本显示，可声明单位 | 空值显示 “—”，零值正常显示 |
| `line` 折线 | 横纵轴等长，含 1 至 2,000 个点，横轴严格递增，纵轴为有限数值或空值 | 空值断线，不补零 |
| `table` 表格 | 列键唯一，行只含声明过的列，单元格为标量或空值 | 缺值显示 “—”，单表最多 100 行、24 列 |

展示块位于任务详情内。每次报告的 `summary` 最多 32 个字段。后端检查前 16 个展示块，每块序列化后最多 64 KiB。相同 `key` 只留下首个有效块。超限、类型未知或校验失败的块计入 `omitted`，其余图表和已发布的结果仍可查看。完全没有展示块时只展示执行信息。

## 三个页面怎样共用

标准页面依赖少量固定语义。自定义图表不能代替这些数据。

| `view` | 页面必需信息 | 可选扩展 |
| --- | --- | --- |
| `backtest` | 账户、按交易日排序的净值、可查询的持仓和订单，空仓可返回空表 | 基准、回撤、换手、归因 |
| `online` | 交易日、信号时点、实际模型版本、证券代码、排名、原始分和排序分 | 价格、昨日排名 |
| `comparison` | 对应的 `online_version`、同一交易日与时点、按证券代码对齐的两侧排名、重放结论 | 成交额、特征差异、进出名单 |

`list_studio_options` 只列已发布版本。下面两条示例分别来自 A158 回测和 Ridge 盘中预测。示例中的 A158 此时已经完成。每条的 `choices` 只列真实存在的组合。行内 `id` 在该版本内唯一。

```json
[
  {
    "protocol_version": 1, "task_name": "a158_backtest", "task_id": "run-a158-01",
    "version": "00000000000000000000000000000001", "view": "backtest",
    "strategy": "a158", "batch": "demo", "slot": "1500", "day": "20261218",
    "published_at": "2026-12-18T07:20:00+00:00",
    "filters": [{"key": "pool", "label": "股票池"}, {"key": "top", "label": "Top N"}],
    "choices": [{"id": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "pool": "all", "top": 5}, {"id": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "pool": "hs300", "top": 10}]
  },
  {
    "protocol_version": 1, "task_name": "ridge_online", "task_id": "run-online-01",
    "version": "00000000000000000000000000000002", "view": "online",
    "strategy": "ridge", "strategy_label": "Ridge", "batch": "spring", "slot": "1435", "day": "20261221",
    "published_at": "2026-12-21T06:35:20+00:00",
    "model_version": "ridge-2026-01",
    "filters": [{"key": "pool", "label": "股票池"}, {"key": "ema", "label": "EMA", "unit": "%"}, {"key": "top", "label": "Top N"}],
    "choices": [{"id": "cccccccccccccccccccccccccccccccc", "pool": "all", "ema": 0, "top": 5}, {"id": "dddddddddddddddddddddddddddddddd", "pool": "all", "ema": 60, "top": 20}]
  }
]
```

例如将来增加“持有天数”，任务只需在 `filters` 中声明 `holding_days`，在已发布的每个适用组合中写入实际天数。Studio 用已有的选择器显示它。未声明该维度的任务不会显示这个选项。

每个筛选项需要稳定的 `key` 和显示名 `label`，可选单位和各取值的显示名。每个组合恰好包含一个 `id` 及所有已声明的筛选键。键、组合 ID 和完整取值组合分别去重。日期区间等只影响本页查看范围的条件不参与组合 ID。

1. **是否有这个页面**由可见视图决定。A158 只有离线研究。有在线记录时可显示“等待晚间对比”。缺少在线证据时禁止补造一份比较。没有任何结果时仍可查执行状态。
2. **选什么**由 `filters` 声明名称和顺序，`choices` 给出合法的值组合。未声明的维度隐藏，只有一个选项时显示固定值。上例 A158 不能选“全市场 Top 10”。Ridge 的 `ema: 0` 表示原始分，与 A158 不支持 EMA 有别。
3. **如何切页**由方案、批次、时点和有相同含义的筛选值决定。先匹配目标页组合，再取目标版本的组合 ID。没有匹配时保留条件并提示缺失。在线与晚间共享交易日，离线保留自己的区间。
4. **三个页面统一取数**时调用 `get_studio_data`，传入选中条目的 `view`、`version` 和组合的 `choice_id`。可选的 `day` 格式为 `YYYYMMDD`，回测默认查看最后一天的持仓和订单，在线与晚间的日期须与发布记录一致。无筛选项的账户可用 `choice({})` 生成仅带 ID 的组合。榜单至少提供一个合法的 Top N。浏览器不能传入任意 Job、磁盘路径或计算参数。
5. **能否对比**取决于同一信号时点、模型版本、上一交易日状态及规则。晚间结果必须引用盘中那次发布。两侧先分别取 Top N，再按证券代码取并集。每只证券至少有一侧排名，缺席一侧留空，不能显示为第零名。

## 发布与恢复

- 统一写入 `<workspace>/tasks/<task_name>/<task_id>/`。`input.json` 保存私有参数，`metadata.json` 保存执行记录，`artifacts/` 保存私有产物，`results/<version>/manifest.json` 声明可发布的视图和组合。查询端直接从各 Task 的 `commit.json` 读取已发布列表。复用已有产物时，`reused_from` 是实际生产任务的 ID，`source.json` 同时记录其名称和 ID。
- 展示 Step 只返回经过校验的公开字段。模型权重、原始异常、完整任务参数和磁盘路径不进入浏览器。前端读取任务详情时使用任务标识，读取正式结果时使用视图、发布版本和组合 ID。
- 先写数据并校验，再一次性写入发布记录，列出本次生效的所有版本。仅有 `manifest.json` 的结果仍在准备中。盘中版本的 `slots` 只记录本批次所需时点。夜间续算按相同要求校验，通过后整组只写一条发布记录，查询时整组读取。并发重试不能重复发布同一份盘中证据。失败、取消或缺少必需列时保留之前的完整结果。读取多个工作区时需在读取组件中逐项指定。
- `protocol_version` 管展示字段的解释，`version` 标识一次结果发布，`model_version` 标识实际权重。版本之间不可替换。遇到不认识的协议主版本，只提示版本不支持，不能按旧规则解释榜单。
- 例如，读取上面 A158 的全市场 Top 5，调用 `get_studio_data` 并传入 `{"view":"backtest","version":"00000000000000000000000000000001","choice_id":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}`。
- `view` 必须为 `backtest`、`online` 或 `comparison`。缺少必填参数、视图名未知或格式错误时返回 422。版本不存在、视图和版本不匹配、组合不属于该版本或找不到指定日期时返回 404。

## 验收用例

| 场景 | 应看到的结果 |
| --- | --- |
| 首个任务正在运行，尚未发布 | 可查执行状态，无虚构账户 |
| A158 只有股票池和 Top N | 只有离线页，不出现 EMA 或晚间页 |
| Ridge 新增一个指标、一条曲线和一列数据 | 现有组件直接展示，无需修改任务名判断或新增 Job |
| 直接训练或在研究命令中运行训练 | 同一种报告能被同一个组件读取 |
| 未知展示块或错误曲线 | 其他内容继续可读，缺值和零值可区分 |
| 跨版本组合、任意路径、写操作 | 后端拒绝，任务数和发布结果保持不变 |
| 晚间引用错误的盘中版本或发布中断 | 不切换正式结果，原版本仍可查询 |
