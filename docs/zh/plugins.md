# 注册策略

[English](../en/plugins.md)

通过 `axonx.plugins` 入口发布 Python 包。将 [plugin.yaml](../../axonx/plugins/a158/plugin.yaml) 和 [research.yaml](../../axonx/plugins/a158/research.yaml) 打入 wheel。显式配置 `plugins` 可以选择加载的插件。

## 实现阶段

参考 [A158 Train](../../axonx/plugins/a158/tasks/train.py)。注册唯一名称，选择阶段协议，定义该阶段的请求。进入计算后才加载模型库。实现名和默认参数写入配方，数据衔接用 Python 表达。切换实现时清除原实现的专属默认值。
