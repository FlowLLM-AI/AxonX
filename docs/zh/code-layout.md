# AxonX 代码导航

[English](../en/code-layout.md)

从[启动服务](quickstart.md)、[五步研究](architecture.md)或[开发 Studio](../../studio/README.md)开始。这里按改动目标列出入口和验证位置。

## 服务和查询

| 想调整什么 | 从哪里读起 |
| --- | --- |
| 配置和启动检查 | [应用入口](../../axonx/core/application.py)继承 `reme_app.Application`，由 `AxonXApp` 按 [Studio 预设](../../axonx/builtin/config/studio.yaml)和[默认选择](../../axonx/builtin/config/default.yaml)选择命名插件 |
| 工作区与查询 | [Studio 清单](../../axonx/plugins/studio/plugin.yaml)、[请求和设置](../../axonx/plugins/studio/schema/queries.py)、[查询 Step](../../axonx/plugins/studio/steps/queries.py)、[读取组件](../../axonx/plugins/studio/components/studio_reader/local.py)。`list_schedules` 使用框架提供的 Step |
| 定时提交 | [时钟 Step](../../axonx/plugins/daily/steps/clock.py) 将阶段解析为任务名。[计划器](../../axonx/plugins/daily/components/daily_planner/local.py) 核算资源，结合[交易日](../../axonx/core/schedule/calendar.py)和[已发布信号](../../axonx/core/schedule/storage.py)筛选候选任务 |
| 执行与发布 | [任务基类](../../axonx/core/tasks/base.py)、[产物交接](../../axonx/core/tasks/offline.py)、[目录与锁](../../axonx/core/result/storage.py)、[草稿校验](../../axonx/core/result/writer.py)、[发布与恢复](../../axonx/core/result/local.py) |

涉及路径授权、定时检查和资源预算时，先核对[服务配置](studio-components.md)。变更执行记录或发布字段时，联动检查 [Python 模型](../../axonx/core/schema/)、[前端类型](../../studio/src/api.ts)和[展示协议](task-protocol.md)。

## A158 插件

[包入口](../../pyproject.toml)和[清单](../../axonx/plugins/a158/plugin.yaml)声明[研究父任务](../../axonx/plugins/a158/tasks/research.py)和五个计算阶段。[父任务的执行逻辑](../../axonx/core/tasks/research.py)按顺序调用各阶段，使用同一个[输入模型](../../axonx/plugins/a158/schema/plan.py)。

| 阶段 | 入口及关键实现 |
| --- | --- |
| 数据准备 | [ETL](../../axonx/plugins/a158/tasks/etl.py)、[行情和输入表](../../axonx/plugins/a158/data/dataset.py)、[特征](../../axonx/plugins/a158/data/features.py)、[标签](../../axonx/plugins/a158/data/labels.py) |
| 训练 | [训练任务](../../axonx/plugins/a158/tasks/train.py)、[训练窗口与模型](../../axonx/plugins/a158/strategy/model.py) |
| 预测 | [模型加载与评分](../../axonx/plugins/a158/tasks/predict.py) |
| 选股 | [股票池与排名](../../axonx/plugins/a158/tasks/portfolio.py) |
| 回测 | [发布账户](../../axonx/plugins/a158/tasks/backtest.py)、[逐日模拟](../../axonx/plugins/a158/strategy/simulation.py) |

## Studio 和测试

- [主页面](../../studio/src/main.tsx)协调[筛选与链接](../../studio/src/selection.ts)、[结果](../../studio/src/results.tsx)、[报告](../../studio/src/reports.tsx)和[调度状态](../../studio/src/schedules.tsx)。[设计稿](../studio-design.md)与[离线预览](../studio-preview.html)只使用模拟数据。
- [研究测试](../../tests/test_a158.py)走本机 CLI 子进程。[查询测试](../../tests/test_queries.py)核对版本、权限及协议示例。[调度测试](../../tests/test_schedule.py)覆盖资源预留和恢复。[前端测试](../../studio/src/selection.test.ts)检查组合及链接。
- 使用 AxonX 的开发命令见[开发与验证](../../README_ZH.md#开发与验证)。

## 验证一个改动

在[源码环境](quickstart.md)中运行 `python -m pytest -q` 和 `ruff check axonx tests`。前端修改还要在 `studio/` 下运行 `npm test` 和 `npm run build`。文档使用[独立构建](../../website/README.md)，不会打入 Studio。

修改示例时，先运行 `python -m pytest -q tests/test_queries.py -k documented_protocol_examples` 校验两种语言的 JSON，再从 [website](../../website/README.md) 运行 `npm run build`，核对命令、导航、源码链接和插图。
