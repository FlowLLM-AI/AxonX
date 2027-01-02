# 源码导航

[English](../en/code-layout.md)

[应用](../../axonx/core/application.py) 装配插件，[执行生命周期](../../axonx/core/tasks/base.py) 写入运行记录，[离线任务](../../axonx/core/tasks/offline.py) 解析生产者和复用，[结果读取](../../axonx/core/result/local.py) 校验发布清单。

## 插件

[A158](../../axonx/plugins/a158/plugin.yaml) 负责计算。[Studio](../../axonx/plugins/studio/plugin.yaml) 提供查询。修改[前端](../../studio/src/main.tsx)后先构建页面，再打包。
