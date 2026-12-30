# 安装与启动

请在 Linux 或 macOS 上使用 Python 3.12+。Windows 用户可在 WSL 中运行以下命令。本指南使用源码安装的 Studio。使用空工作区即可验证连接，无需准备行情。

## 从 PyPI 安装

```sh
pip install axonx
axonx --help
```

以上命令可以查看已发布的命令行工具。要运行下文的 Studio 命令，请在另一个新建的虚拟环境中从源码安装。

## 从源码安装

准备 Node.js 22.13+ 和 npm。先构建 Studio，将网页资源写入 `axonx/static/`，再安装 Python 包。开发依赖包括测试工具。

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
pip install -e ".[dev]"
```

从源码安装时会一并安装 `reme-app` 和 `finance-mcp`。版本范围见 [pyproject.toml](../../pyproject.toml)。

## 准备两个终端

在同一目录打开两个终端，激活同一个 Python 环境。**两个终端各执行一次**以下命令，按提示输入相同的私密令牌。

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

## 终端一 · 启动 Studio

```sh
axonx start workspace.root=./.axonx/research
```

打开[本机 Studio](http://127.0.0.1:8081/)，用户名是 `studio`，密码为令牌。默认预设会加载 Studio 和 A158。仅查询历史结果时可在命令中加上 `config=studio`。保持服务运行。

## 终端二 · 验证连接

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

等到 `"ready": true`。新目录的两次查询都返回 `[]`。已有工作区时，在终端一填入它的绝对路径。客户端 URL 用来选择服务，数据目录由服务决定。

如果工作区为空，可以[运行一次研究](workflow.md)生成结果。完成后用 Ctrl+C 结束前台服务。
