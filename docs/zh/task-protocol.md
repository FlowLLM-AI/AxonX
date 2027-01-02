# 任务文件和发布

[English](../en/task-protocol.md)

每次执行都有 `tasks/<task_name>/<task_id>/`。[TaskRef](../../axonx/core/schema/report.py) 由这两个字段组成。`parent_task_id` 用于归组，`upstream` 记录直接数据依赖。

## 任务文件

`run.json` 记录状态、时间、进度和输入快照。`args.json` 保存生效的业务参数。可选的 `report.json` 包含有大小限制的指标、折线和表格。ETL 与 Train 交付 `metadata.json`。[DatasetSchema](../../axonx/core/schema/artifacts.py) 描述样本键、有序特征、标签和辅助列。ModelManifest 列出生效日、模型和文件校验值。`data/` 的格式由插件决定。

## 提交

[Publication](../../axonx/core/result/writer.py) 在 `results/` 写入公开表和清单。查询只沿 `commit.json` 读取已提交结果。每个组合由生产任务和 `choice_id` 定位。回测提供每日净值、持仓和订单，盘中和对比提供排名与模拟调仓。一个任务可以分项提交。
