# 编写第一个任务插件

[English](../en/plugins.md)

最小示例只上报一条进度曲线，无需行情或自建页面。在一个新目录里创建下列文件。

## 1. 声明包入口

`pyproject.toml`

```toml
[build-system]
requires = ["setuptools>=77"]
build-backend = "setuptools.build_meta"

[project]
name = "desk-example"
version = "0.1.0"
dependencies = ["axonx"]

[project.entry-points."axonx.plugins"]
desk = "desk"

[tool.setuptools.package-data]
desk = ["plugin.yaml"]
```

## 2. 注册具体任务

创建 `desk/__init__.py`、`desk/tasks/__init__.py`，各写一句英文说明和 `__all__ = []`。新增 `desk/plugin.yaml`，模块路径相对于 `desk`。

```yaml
backends:
  - tasks.example
```

将[展示协议](task-protocol.md)中的 Python 示例保存为 `desk/tasks/example.py`。它会注册 `example` 并写入一条训练曲线。

## 3. 安装、选择与验证

在已有 AxonX 的环境中，进入新插件的 `pyproject.toml` 所在目录执行下列命令。显式指定后只加载 `desk`。默认配置选择 `studio` 和 `a158`。

```sh
pip install -e .
axonx plugin list
axonx task 'plugins=["desk"]' help name=example
axonx task 'plugins=["desk"]' workspace.root=./.axonx/demo example
```

任务应返回 `state=succeeded`。要在 [Studio](quickstart.md) 验证，请先停止占用 8081 端口的服务，在两个终端设置同一 `AXONX_TOKEN`。终端一在插件目录执行第一条命令，终端二执行其余命令。

```sh
axonx start config=studio workspace.root=./.axonx/demo
```

```sh
axonx list_task_runs task_name=example include_reports=true --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

在 `reports` 中找到 `etl` 的 1200 行摘要和 `train` 的三点损失曲线。全新目录的第二次查询返回 `[]`，因为该任务只上报进度。用完后在终端一按 Ctrl+C 停止服务。

## 4. 串起多个阶段

要添加 `desk_research`，注册一个继承 [ResearchTask](../../axonx/core/tasks/research.py) 的父任务。`input_model` 使用各阶段共用的计划模型，`stages` 按顺序列出五个可直接执行的任务名。在 `plugin.yaml` 中列出父任务与各阶段模块。参见 [A158 父任务](../../axonx/plugins/a158/tasks/research.py)和[清单](../../axonx/plugins/a158/plugin.yaml)。父任务在同一进程中依次调用各阶段，批次锁由各阶段自行获取。
