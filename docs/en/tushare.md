# Locate a market snapshot

[中文](../zh/tushare.md)

## Resolve the directory

A158 reads published finance-mcp partitions. It never fetches market data. [The path resolver](../../axonx/core/schedule/calendar.py) uses the first applicable source.

1. `AXON_MARKET_ROOT` points directly to the market directory. To test a lower-priority source, remove this key from both your shell environment and the launch directory’s `.env`. An empty value fails validation.
2. A nonempty `FINANCE_WORKSPACE` selects `<workspace.resource_dir>/tushare` under that directory. The default is `resource/tushare`.
3. `workspace.market_root` accepts an absolute path or a path relative to the AxonX workspace. Omit it or use `null` to try the next source. An empty string fails validation.
4. The fallback is a sibling `finance` directory with the same resource layout.

With `workspace.root=./.axonx/research` and the first three sources unset, the default is `./.axonx/finance/resource/tushare`. The [synthetic run](workflow.md) overrides the location for one command.

## Verify seven tables

[The dataset builder](../../axonx/plugins/a158/data/dataset.py) asks for the following inputs in one snapshot.

| Tables | Why they matter |
| --- | --- |
| `trade_cal` · `daily` | Match each open session to its daily quotes. |
| `adj_factor` · `stk_limit` | Adjust holdings and check price limits. |
| `stock_basic` · `namechange` | Reconstruct listings and historical security names. |
| `index_weight` | Determine membership in the CSI 300 pool. |

The calendar, company list and name changes (`trade_cal`, `stock_basic` and `namechange`) are static tables. The other four inputs use partitions. ETL aligns the calendar from the earliest daily quote through `end`. Moving `start` forward changes the training window and cannot repair gaps in earlier inputs. The longest [feature window](../../axonx/plugins/a158/data/features.py) needs 60 sessions and the history check requires at least 80% coverage.

## If a session is missing

Compare every open session from the first quote through `end` with the dates in `daily`. A missing market partition can stop ETL with `Missing open session in daily quotes`. Repair the source in finance-mcp and publish it before retrying. Removing an individual suspended stock from a result is a different question from missing a whole day. See [market alignment](../../axonx/plugins/a158/data/market.py).
