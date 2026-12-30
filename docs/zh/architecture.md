# AxonX 应用与策略插件

[English](../en/architecture.md)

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

## 2. 一个批次如何交接

[清单](../../axonx/plugins/a158/plugin.yaml)同时注册 [a158_research](../../axonx/plugins/a158/tasks/research.py) 和[五个阶段](workflow.md)。[父任务](../../axonx/core/tasks/research.py)在同一进程中用 `ctx.run_task()` 依次调用各阶段，共用同一份计划。每个阶段有自己的 ID 和产物目录。失败或取消后停止，输入就绪时也可单跑某个阶段。

[OfflineTask](../../axonx/core/tasks/offline.py)按策略、批次和时点加锁。它沿 `source.json` 找到成功的生产者，核对文件和大小，通过硬链接复用产物，原子替换当前阶段的 `dataset.json`。同一阶段再次执行时，`reused_from` 指向首次生产该结果的任务。上游有分叉或文件缺失时停止。

重复同一计划会复用已有 ETL，更新外部行情后若想重算，必须换批次。只调整 Top N 时可以沿用已有排名。

## 3. 执行与发布

[BaseTask](../../axonx/core/tasks/base.py) 在 `execute(ctx)` 读取 `ctx.request`，创建执行目录和状态记录，再调用具体的计算函数。失败保留错误类型，进度报告按需展开。研究只复用已成功且产物完整的上游，执行摘要不是发布凭据。

[Publication](../../axonx/core/result/writer.py) 负责写入并校验账户或榜单，[LocalResults](../../axonx/core/result/local.py) 负责提交版本与恢复中断的发布。文件格式和整组提交条件见[保存、发布与恢复](task-protocol.md#发布与恢复)。
