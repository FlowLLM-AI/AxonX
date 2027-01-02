# 任务的职责

[English](../en/architecture.md)

`AxonXApp` 继承 `reme_app.Application`。[装配](../../axonx/core/application.py)时固定注册名对应的插件、阶段、实现和依赖版本。同一插件可以注册同一阶段的多个实现，调用时用唯一的任务名选择。

## 依赖顺序

[Research](../../axonx/core/tasks/research.py) 读取插件配方，校验所有覆盖项，再按依赖提交六个阶段。Train 读取数据集，Predict 读取指定的数据集和模型。Evaluate 与 Selection 分别读取预测和数据集，Backtest 读取选股及对应数据集。评估失败会反馈给父任务，独立回测仍可完成。

## 自动复用

宿主先定位实际生产者，再匹配有效输入。对同一计算加锁，验证已提交文件，命中时用 `reused_from` 记录来源。每次提交都有独立 ID。对某一步设置 `force` 可强制重算。
