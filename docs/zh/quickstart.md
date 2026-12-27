# 安装与启动

请在 Linux 或 macOS 上使用 Python 3.12+。Windows 用户可在 WSL 中运行以下命令。在新建的虚拟环境中选择一种安装方式。使用空工作区即可验证 Studio，无需准备行情。

## 用 pip 安装

```sh
python -m pip install "axonx>=0.4,<0.5"
python -m pip show axonx
```

发布包包含网页资源和 A158 插件，无需安装 Node.js。

## 从源码安装

准备 Node.js 22.13+ 和 npm。先构建 Studio，将网页资源写入 `axonx/static/`，再安装 Python 包。开发依赖包括测试工具。

```sh
git clone https://github.com/FlowLLM-AI/AxonX.git
cd AxonX
(cd studio && npm ci && npm run build)
python -m pip install -e ".[dev]"
```

两种方式都会安装 `reme-ai[core]` 和 `finance-mcp`。版本范围见 [pyproject.toml](../../pyproject.toml)。

## 准备两个终端

在同一目录打开两个终端，激活同一个 Python 环境。**两个终端各执行一次**以下命令，按提示输入相同的私密令牌。

```sh
export AXONX_TOKEN="$(python -c 'import getpass; print(getpass.getpass("AXONX_TOKEN "))')"
```

## 终端一 · 启动 Studio

```sh
axonx start workspace.root=./.axonx/research
```

打开[本机 Studio](http://127.0.0.1:8081/)，用户名是 `studio`，密码为令牌。默认预设会加载 A158。仅查询历史结果时可在命令中加上 `config=studio`。保持服务运行。

## 终端二 · 验证连接

```sh
axonx health_check --url http://127.0.0.1:8081
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

等到 `"ready": true`。新目录的两次查询都返回 `[]`。已有工作区时，在终端一填入它的绝对路径。客户端 URL 用来选择服务，数据目录由服务决定。

接下来可以[看懂 Studio](studio.md)或[运行一次研究](workflow.md)。完成后用 Ctrl+C 结束前台服务。
