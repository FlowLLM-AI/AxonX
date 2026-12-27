# AxonX

AxonX 基于 `reme.app.Application` 开发，提供计算任务协议、只读 Studio 和一个收盘后运行的 Alpha158 示例。行情由 finance-mcp 发布。AxonX 只读取已发布的分区。

包版本与服务的 `version` 接口都读取 [axonx/_version.py](axonx/_version.py)。Studio 随 AxonX 一起打包。

## 单机启动

从源码安装需要 Python 3.12 和 Node.js 22.13 或更高的兼容版本。在仓库根目录构建页面并安装项目。使用已包含 Studio 的 wheel 时可直接启动服务。两种安装方式都会按 [pyproject.toml](pyproject.toml) 引入 `reme-ai[core]>=0.5.0,<0.6`。

先在环境变量或未纳入版本管理的 `.env` 中设置 `AXONX_TOKEN`。示例将任务、日志和进程状态保存在 Git 忽略的 `.axonx/` 下。`workspace.root` 相对于启动目录解析。

```sh
(cd studio && npm ci && npm run build)
python -m pip install -e .
axonx start workspace.root=./.axonx/research
```

打开 [Studio](http://127.0.0.1:8081/)，用户名为 `studio`，密码为 `AXONX_TOKEN` 的值。初次进入空工作区时没有结果。启动服务不会运行研究或训练。另开终端，使用相同的令牌查看执行记录。

```sh
axonx list_task_runs --url http://127.0.0.1:8081
axonx list_studio_options --url http://127.0.0.1:8081
```

远程 CLI 可通过 `AXONX_URL` 指定服务根地址，显式传入的 `--url` 优先。网页和远程 CLI 使用同一套 [HTTP 查询](docs/studio-components.md#四个查询)。默认只开放这四个查询和 `version`、`help`、`health_check`。持有令牌的人可以调用当前服务开放的全部 Job。

## 选择策略与工作区

[studio.yaml](axonx/builtin/config/studio.yaml) 声明页面、读取组件和四个查询。[default.yaml](axonx/builtin/config/default.yaml) 继承这份配置并启用随包提供的 [a158](axonx/plugins/a158/plugin.yaml)。可使用 `config=studio` 或 `'plugins=[]'` 仅查看已有结果，保留通用查询。安装其他策略包后，先用 `axonx plugin list` 查看可发现的入口，再按名称选择需要加载的插件。显式提供的插件列表会替换配置里的选择。

```sh
axonx task help
axonx task help name=a158_research
axonx task 'plugins=["a158"]' help
axonx start config=studio workspace.root=./.axonx/archive service.port=8082
```

两个实例默认各读自己的工作区。需要联查历史结果时，见[额外工作区和定时检查](docs/studio-components.md)。

## 运行一次研究

手动计算无需启动服务或提供令牌。将 `FINANCE_WORKSPACE` 指向含 `resource/tushare` 的行情工作区。已设的 `AXON_MARKET_ROOT` 会优先指定行情目录，详见[路径选择](docs/studio-components.md#配置与工作区)。日期使用真实有效的八位年月日。记录和产物写入 `workspace.root` 下的 `tasks/<task_name>/<task_id>/`。

```sh
export FINANCE_WORKSPACE=/path/to/finance-workspace
axonx task workspace.root=./.axonx/research a158_research \
  batch=example start=20190101 cutoff=20240101 end=20241231 \
  'tops=[5,10,20]' rounds=100
```

[五步研究](docs/axon-refactor.md)依次执行数据准备、训练、预测、选股和回测。任一步失败即停止，换成具体任务名即可单步重跑。只调整 `tops` 时，直接运行 `a158_backtest` 可复用已有排名。

A158 用截至当天收盘的行情计算 158 列特征，对训练截止日前已知的标签拟合 LightGBM。示例按收盘价模拟交易，处理停牌、复权、涨跌停和简化费用，提供全市场和沪深 300 的离线回测。

## 开发插件

在 Python 包的 `pyproject.toml` 中声明 `axonx.plugins` 入口，在入口指向的目录里放一份 [plugin.yaml](axonx/plugins/a158/plugin.yaml)。`backends` 列出直接声明任务的模块。任务实现、`run.report` 示例与结果格式见[展示协议](docs/task-protocol.md)，查找具体实现见[代码导航](docs/code-layout.md)。

## 开发与验证

按[Studio 开发说明](studio/README.md)构建前端后，在项目根目录执行以下命令。测试使用合成行情。构建 wheel 时使用刚生成的 `axonx/static/`。

```sh
python -m pip install -e ".[dev]"
ruff check axonx tests
python -m pytest -q
python -m pip wheel --no-deps --wheel-dir dist .
```

[交互设计稿](docs/studio-design.md)和[离线原型](docs/studio-preview.html)只用于评审模拟页面。实际功能和链接格式见 [Studio 使用说明](studio/README.md#页面如何选择结果)。
