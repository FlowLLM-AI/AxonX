# 参与 AxonX 开发

[English](CONTRIBUTING.md)

可以用中文或英文[提交问题](https://github.com/FlowLLM-AI/AxonX/issues/new/choose)。从 [A158 模拟示例](docs/zh/workflow.md)开始，指出结果最早在哪一步出现差异。示例和日志中请去掉令牌、受限行情及私有策略。

## 先构建 Studio

根据 [pyproject.toml](pyproject.toml) 和 [Studio 的 Node 要求](studio/package.json)准备独立环境。在仓库根目录运行以下命令。

```sh
npm ci --prefix studio
npm run build --prefix studio
pip install -e ".[dev]"
```

修改 [Studio 源码](studio/src/)和[静态资源](studio/public/)后，先重新构建，再安装宿主或打包。生成的 `axonx/static/` 目录不提交到 Git。

## 按改动选择检查

| 改动 | 参考 | 检查 |
| --- | --- | --- |
| A158 输入、训练或回测 | [研究流程](docs/zh/workflow.md) | `python -m pytest -q tests/test_a158.py` |
| 任务记录、报告或查询 | [任务协议](docs/zh/task-protocol.md) | `python -m pytest -q tests/test_queries.py` |
| 定时任务 | [插件指南](docs/zh/plugins.md) | `python -m pytest -q tests/test_schedule.py` |
| Studio | [前端开发](studio/README.md) | `npm test --prefix studio` 和 `npm run build --prefix studio` |
| 文档 | [文档站指南](website/README.md) | `npm ci --prefix website` 和 `npm run build --prefix website` |
| 容器 | [本地 Docker](docs/zh/quickstart.md#docker) | 打开一份模拟结果，确认任务目录以只读方式挂载。 |

各插件自己维护[插件配置](axonx/plugins/)。修改公共宿主时，还要确认单独使用 `config=studio` 可以运行。中英文示例同步更新。提交合并请求时附上验证命令和结果。

## 测试和打包

使用干净的构建目录，检查 wheel 里的 Studio 文件与本次构建一致。

```sh
pre-commit run --all-files
python -m pytest -q
python -m build
python -m twine check --strict dist/*
python .github/scripts/check_distributions.py
```

[持续集成](.github/workflows/ci-python.yml)在源码目录外测试安装好的 wheel。[GitHub Release](.github/workflows/release-python.yml) 的标签使用 `v` 加[源码版本号](axonx/_version.py)。发布后，工作流会把通过测试的 wheel 和源码包附到该版本。默认关闭 PyPI 发布。要为稳定版启用发布，维护者需在 PyPI 为 `release-python.yml` 和 `pypi` 环境配置可信发布者，再将仓库变量 `PUBLISH_TO_PYPI` 设为 `true`。
