# 读取器和调度

[English](../en/studio-components.md)

[LocalStudioReader](../../axonx/plugins/studio/components/studio_reader/local.py) 从获准的工作区读取展示字段。附加工作区相对当前工作区解析。私有文件由插件管理。

## 调度

托管作业通过 [Core 时钟](../../axonx/core/schedule/clock.py) 指定插件及阶段到任务名的映射。策略计划器按优先级提出请求，宿主校验请求、扣除活动任务占用的 CPU 和 GPU 并去重。单独使用 Studio 和手工运行 A158 均无需计划器。
