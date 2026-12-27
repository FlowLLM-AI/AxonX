# 编写第一个任务插件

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
dependencies = ["axonx>=0.4,<0.5"]

[project.entry-points."axonx.plugins"]
desk = "desk"

[tool.setuptools.package-data]
desk = ["plugin.yaml"]
```

## 2. 注册具体任务

创建两个空文件 `desk/__init__.py`、`desk/tasks/__init__.py`。新增 `desk/plugin.yaml`，模块路径相对于 `desk`。

```yaml
backends:
  - tasks.example
```

将[展示协议](task-protocol.md)中的 Python 示例保存为 `desk/tasks/example.py`。它会注册 `example` 并写入一条训练曲线。

## 3. 安装、选择与验证

在已有 AxonX 的环境中，进入新插件的 `pyproject.toml` 所在目录执行下列命令。显式选择会替换默认的 A158。

```sh
python -m pip install -e .
axonx plugin list
axonx task 'plugins=["desk"]' help name=example
axonx task 'plugins=["desk"]' workspace.root=./.axonx/demo example
```

结果中应出现 `succeeded`。用相同的工作区启动 Studio 即可查看报告。此任务不发布账户。只有提供全部[离线阶段](architecture.md)，才会有 `desk_research` 这样的组合命令。每个阶段都要提供一个可直接执行的任务。五个任务的输入结构必须一致，只有顶层的模型标题可以不同。参见 [A158 清单](../../axonx/plugins/a158/plugin.yaml)和[发现规则](../../axonx/core/application.py)。
