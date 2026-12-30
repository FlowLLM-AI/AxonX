# 找到行情快照

[English](../en/tushare.md)

## 确定目录

A158 读取 finance-mcp 已经发布的分区，不负责下载行情。[路径解析器](../../axonx/core/schedule/calendar.py)按以下优先级选择目录。

1. `AXON_MARKET_ROOT` 直接指向行情目录。要测试其他来源，需同时从当前终端和启动目录的 `.env` 中移除该变量。空字符串会报错。
2. 非空的 `FINANCE_WORKSPACE` 指向工作区，读取其下的 `<workspace.resource_dir>/tushare`，默认为 `resource/tushare`。
3. `workspace.market_root` 支持绝对路径和相对于 AxonX 工作区的路径。省略或设为 `null` 会继续查找下一项。空字符串会报错。
4. 最后查找工作区同级的 `finance` 目录，使用相同的资源布局。

以 `workspace.root=./.axonx/research` 为例，未设置前三项时会读 `./.axonx/finance/resource/tushare`。[模拟行情](workflow.md)显式指定另一目录，只影响该条命令。

## 核对七张表

[数据集构建器](../../axonx/plugins/a158/data/dataset.py)从同一份快照读取下列输入。

| 表 | 用途 |
| --- | --- |
| `trade_cal` · `daily` | 把每个开市日对应到当天报价。 |
| `adj_factor` · `stk_limit` | 处理复权与涨跌停限制。 |
| `stock_basic` · `namechange` | 还原上市区间和历史证券名称。 |
| `index_weight` | 判断沪深 300 成分股归属。 |

`trade_cal`、`stock_basic`、`namechange` 是静态表，其余四张按分区读取。ETL 从最早的日线报价对齐到 `end`。调晚 `start` 只会改变训练范围，不能跳过前面的缺口。最长的[特征窗口](../../axonx/plugins/a158/data/features.py)需要 60 个交易日，历史覆盖率至少为 80%。

## 缺少交易日时

比较交易日历与 `daily` 的完整日期范围。缺失整个开市日的报价会触发 `Missing open session in daily quotes`。在 finance-mcp 侧补齐并发布分区，再运行 ETL。注意区分个股停牌与全市场缺一天。详见[行情对齐](../../axonx/plugins/a158/data/market.py)。
