# AxonX 应用与策略插件

[AxonXApp](../../axonx/core/application.py) 负责装配应用。[默认配置](../../axonx/builtin/config/default.yaml)选择 [Studio](../../axonx/plugins/studio/plugin.yaml) 和 [A158](../../axonx/plugins/a158/plugin.yaml)。`config=studio` 只读已有结果。[Daily](../../axonx/plugins/daily/plugin.yaml) 提供计划器和时钟 Step，按部署配置启用。命令行显式传 `plugins` 时，列表决定加载范围。`plugins=[]` 只保留框架能力。

`core/` 提供共享的执行、发布和工作区协议。各插件在 `schema/` 声明输入和设置，组件维护共享资源，Step 处理一次请求，Task 编排独立计算。A158 的行情处理和模型代码在 `data/` 和 `strategy/`，任务执行时才加载计算库。

![计算任务写入工作区，Studio 只读取运行记录和已发布版本。](../figure/publication.svg)

## 1. Job 与 Task 的分工

**Job 组织服务里的步骤，顶层 Task 在独立进程里完成一次计算。** 查询结果只需要 Job。手动训练只需要 Task。只有定时检查需要发起计算时，两者才串起来。

| 对象 | 负责什么 | 例子 |
| --- | --- | --- |
| Component | 提供可复用的能力，由使用它的进程管理实例 | 读取结果、检查行情是否就绪 |
| Step | 完成 Job 中的一步，可调用组件 | 校验筛选项、决定本次需要提交哪些 Task |
| Job | 按顺序执行一个或多个 Step，供接口或定时器调用 | 查询在线榜单、检查盘中信号 |
| Task | 校验输入，执行同步计算，写入进度和产物 | ETL、训练、在线预测 |

```text
查结果    Studio → 查询 Job → Step → 读取组件 → 工作区
自动执行  定时器 → 内部 Job → Clock Step → 0 到多个 Task 请求 ┐
手动执行  本机终端或 SSH → 目标机器上的 CLI → Task 请求        ┴→ 执行器 → 独立进程 → 工作区
```

手动任务跟随发起它的 CLI。定时检查由 Worker 执行，符合条件的任务交给守护进程。替换 Worker 时，已受理的任务保留执行 ID 和进程号。正常停服时取消托管任务，独立 CLI 任务不受影响。详见[调度与查询](studio-components.md)。

## 2. 五个离线 Task 怎样交接

```text
AxonX    a158_etl  → a158_train  → a158_predict  → a158_portfolio  → a158_backtest
交付       数据集         权重          逐股分数           排名             回测账户
```

每个箭头表示下一次独立提交。下一步可以沿来源记录回到更早的任务，例如预测需要训练权重和 ETL 特征，回测需要排名和原始估值行情。无需把整张表或内存中的模型放进请求。

| 任务 | 必需输入 | A158 保存什么 |
| --- | --- | --- |
| ETL | 行情快照、日期、信号时点、特征方案 | 158 列及列序、标签、可交易性、指数归属、估值报价 |
| 训练 | ETL 引用、训练截止、模型参数 | LightGBM `model.txt`、列序和权重版本 |
| 离线预测 | 训练引用、对应的 ETL 引用和预测窗口 | 按日逐股分数、可买标记、股池所需字段 |
| 选股 | 预测引用、股池、排序规则 | 全市场、沪深 300 各自的稳定排序，无 EMA |
| 回测 | 排名引用、估值行情、Top N、账户规则 | 示例收盘价模拟，保存净值、持仓、订单 |

前三步和选股只写任务产物与进度。回测校验通过才发布 `backtest` 视图。A158 保持 15:00 日线示例。

A158 插件在[清单](../../axonx/plugins/a158/plugin.yaml)中同时注册[研究父任务](../../axonx/plugins/a158/tasks/research.py)和五个阶段。[父任务](../../axonx/core/tasks/research.py)用 `ctx.run_task()` 将同一份计划按顺序传给各阶段。五个阶段在父进程中同步运行，各有独立的 ID 和产物目录。任一阶段失败或取消，后续阶段就停止。输入就绪后，也可单独运行对应的 Task。

[OfflineTask](../../axonx/core/tasks/offline.py) 锁定方案、批次和时点，从成功任务的 `source.json` 还原上游关系。新阶段通过硬链接复用文件，原子写入自己的 `dataset.json`。重复执行同一阶段时，`reused_from` 记录真正的生产者。缺少前一步、上游冲突或文件缺失时停止。改变模型、股池或 EMA 需换批次。只调整 Top N 时，可复用完整排名，直接重跑回测。

## 3. 执行与发布

[BaseTask](../../axonx/core/tasks/base.py) 在 `execute(ctx)` 读取 `ctx.request`，创建执行目录和状态记录，再调用具体的计算函数。失败保留错误类型，进度报告按需展开。研究只复用已成功且产物完整的上游，执行摘要不是发布凭据。

[Publication](../../axonx/core/result/writer.py) 负责写入并校验账户或榜单，[LocalResults](../../axonx/core/result/local.py) 负责提交版本与恢复中断的发布。文件格式和整组提交条件见[保存、发布与恢复](task-protocol.md#发布与恢复)。
