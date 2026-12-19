# AxonX · 量化研究框架

用 `import axonx` 实现一个策略，交给 FlowLLM 启动任务。AxonX 负责行情快照、按批次隔离计算、交易模拟、结果发布和 [Studio](studio/README.md)。内置策略 Alpha158 只做离线研究。行情由独立的 finance-mcp 服务下载。

## 开发自己的 Task

[最小示例](examples/signal.py) 接收一组分数，按分数降序、代码升序发布在线排名。它只依赖公开接口。示例分数由调用者提供，方便验证接入。

1. 继承 `axonx.TaskInput` 定义参数。保留 `batch` 和 `slot`，分别代表模型批次和信号时点。
2. 用 `@axonx.register("rank_signals")` 注册 `axonx.Task` 子类，填写 `strategy` 和 `input_model`。在模块的 `__all__` 中导出任务类。
3. 实现 `compute(ctx, args, folder)`。框架创建并锁定 `research/<strategy>/<batch>/<slot>/`。耗时循环调用 `ctx.check_cancelled()`，阶段切换用 `ctx.report(stage="...")`。
4. 用 `axonx.market(ctx.paths).snapshot(...)` 固定行情。在线结果用 `self.publication(ctx, args, "online", day).rankings(...)` 发布。必填列为 `pool`、`ema_percent`、`rank`、`ts_code`、`pred`、`score`。对比页还需 `ts_code_confirmed` 和 `score_confirmed`。
5. 离线策略用 `pub = self.publication(ctx, args, "backtest", day)`，把 `pub.portfolio(pool, ema, top)` 传给 `axonx.simulate`。全部账户完成后调用 `pub.publish(pools=..., emas=..., tops=...)`。目录更新后 Studio 才能读取新版本。
6. 在[应用入口](examples/__init__.py)继承 `axonx.Application`，把任务模块追加到 `modules` 中。`axonx.run_cli` 启动应用。定时运行时配置 cron Job，在 Step 检查数据后调用 `await axonx.submit(ctx, name, args)`。

安装完成后，在本仓库根目录运行 `python -m examples start`。另开终端，使用相同的 `FLOWLLM_TOKEN` 和端口 8081，提交示例并刷新 Studio。

```sh
python -m examples research task=rank_signals 'args={"batch":"demo","slot":"1445","day":"20261218","scores":{"A":0.2,"B":0.8}}'
python -m examples result_catalog
```

示例和内置应用都默认监听 8081。需要同时运行时请调整端口。

## 启动

在这三个项目的共同父目录，用 Python 3.12 或 3.13 的独立环境安装本地包。托管服务和客户端分别在两个终端运行，两端预先设置相同的私有 `FLOWLLM_TOKEN`。不要给研究服务设置行情供应商令牌。

```sh
python -m pip install ./flowllm ./finance-mcp ./AxonX
export FINANCE_WORKSPACE="$HOME/market/finance"
axonx start workspace_dir="$HOME/market/axonx"
```

`FINANCE_WORKSPACE` 指向 finance-mcp 服务的工作区，默认读取其下的 `resource/tushare/`。若修改了 `resource_dir`，两端配置同一相对目录。未设置时默认读取本服务工作区旁边的 `finance/`。研究开始前需要 `trade_cal`、`stock_basic`、`namechange`、`daily`、`adj_factor`、`stk_limit`、`index_weight`。日线必须覆盖训练及预测期间的开市日，并为滚动指标预留历史。

## 运行

下例假设已有覆盖至 2026 年 12 月 18 日的行情。在另一个终端执行。

```sh
export FLOWLLM_URL=http://127.0.0.1:8081
axonx manage_task action=types
axonx research task=a158_research request_key=a158-20261218-01 \
  'args={"batch":"a158","start":"20150101","cutoff":"20230101","end":"20261218","label":"rank","preset":"axonx","rounds":1000,"tops":[5,20]}'
axonx manage_task action=list name=a158_research
axonx result_catalog
```

提交后按 `answer.task_id` 查询 `axonx manage_task action=get task_id="$TASK_ID"`。同一请求重试沿用 `request_key`。修改输入或重新训练应换键。`cutoff` 是预测起点，训练只用标签目标日严格早于该日的样本。调整模型参数建议换 `batch`，同批次按目录锁串行。

| Task | 工作 |
| --- | --- |
| `a158_research` | 顺序执行 ETL、训练、预测、选股、回测 |
| `a158_etl` | 固定数据版本，计算 158 列特征、标签和持仓行情 |
| `a158_train` | 根据时间划分验证集，早停确定轮数，再按全训练集拟合 LightGBM |
| `a158_predict` | 按固化的特征列序打分 |
| `a158_portfolio` | 对全市场和沪深 300 的可买证券分别排序 |
| `a158_backtest` | 按 TopN 独立记账，完成后发布 |
| `a158_analysis` | 复用 ETL，生成因子分析和逐日统计 |
| `a158_compare` | 复用 ETL，组合 rank、csz 两种标签和 axonx、qlib 两套参数进行四次研究 |

单步复用同一批次和参数。`research/a158/<batch>/1500/run.json` 记录输入快照、执行进度。`published/catalog.json` 指向可读版本。`1500` 是日频研究信号标签，回测的执行价仅为模拟假设。

## 定时和停止

`axonx/builtin/default.yaml` 中的 `a158_refresh` 默认关闭。首次人工训练后可在启动时追加 `jobs.a158_refresh.enabled=true`，工作日上海时间 22:30 检查七表。定时计划的模型配置需与训练一致。刷新会重算特征、预测、组合、回测，训练样本、参数或权重指纹变化时拒绝复用，需显式训练。同一应用内的多个策略共用结果目录，以策略名和批次区分。

```sh
axonx daemon stop workspace_dir="$HOME/market/axonx"
python -m pytest -q
```

测试只使用临时合成行情。
