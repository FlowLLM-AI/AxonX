# 安装与启动

[English](../en/quickstart.md)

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

终端一运行服务，终端二发请求。两边进入同一目录并激活刚安装 AxonX 的环境。`export` 只对当前终端及其子进程生效，所以两边都要执行下面这行命令，输入同一枚私密令牌。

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

| 观察结果 | 怎样判断 |
| --- | --- |
| `health_check` 返回 `"ready": true` | 服务已就绪。若返回 401，检查当前终端的 `AXONX_TOKEN` 是否与服务一致。 |
| 两个列表都是 `[]` | 新工作区的正常结果。已有数据时，核对终端一的 `workspace.root`，必要时用绝对路径重启。 |
| 有执行记录，选项仍为 `[]` | 运行过任务，尚无可展示的发布结果。按[查询说明](queries.md)核对回测状态和报告。 |

`--url` 选择要连接的服务，数据目录由启动服务的进程决定。

保留终端一的服务。在终端二[用模拟行情跑通 A158](workflow.md)，刷新 Studio 就能看到第一条曲线。已有结果时直接看[如何读账户](studio.md)。用完后在终端一按 Ctrl+C 停服。

## Docker

在仓库根目录使用 Docker Compose。容器构建 Studio 并以 `config=studio` 启动，只读取已有结果，不加载策略或训练模型。

在仓库根目录的 `.env` 中为 `AXONX_TOKEN` 设置一个私密值，格式见 [example.env](../../example.env)。下面的目录可以为空，也可以包含[模拟回测](workflow.md)的结果。

```sh
mkdir -p .axonx/research/tasks
docker compose up --build --wait
docker compose exec axonx axonx list_task_runs
```

打开 [Studio](http://127.0.0.1:8081/)，以 `studio` 为用户名、令牌为密码登录。空目录会返回 `[]`。要查看其他结果，在 `.env` 中把 `AXONX_TASKS_DIR` 指向已有 `tasks/` 目录的绝对路径，再次执行 `docker compose up --wait`。挂载为只读，容器用户需要有文件读取权限。

[docker-compose.yml](../../docker-compose.yml) 只向本机开放 `127.0.0.1:8081`。端口占用时，在 `.env` 中调整 `AXONX_PUBLISHED_PORT`。从宿主机访问时，`AXONX_URL` 应使用映射后的端口，客户端和服务端使用同一个 `AXONX_TOKEN`。在原终端运行 `docker compose down` 停止服务并保留数据。
