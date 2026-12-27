# Read a Studio result

## Check the run first

A task has an execution ID as soon as it starts. Look for its name, status and update time. Expand the reports to read a stage summary, metrics, a curve or a table. An unfinished or failed task can still have useful reports. A successful training task can have weights and no account.

## Select a published account

Open the backtest view, select the strategy, batch and signal time, then choose an available pool and Top N. The default A158 strategy publishes offline backtests. Other plugins can publish intraday rankings and evening comparisons. The UI only offers combinations present in a version.

Examine the date range, daily net value, positions and orders together. Compare two plans over the same window. If the catalog is empty, follow [the publication checks](troubleshooting.md).

Side-by-side curves require **different strategies** with the same batch, slot, final day, filter keys and selected combination. With A158 alone, inspect different Top N values one at a time. See [comparison selection](../../studio/src/results.tsx).

## Share the selection

Copy the URL from the running Studio. A link such as `#view=backtest&strategy=a158` describes a selection, and recipients still need access to the same service. The selector restores available dimensions from the [catalog](queries.md). A missing `ema` hides the filter, while `ema=0` selects raw scores.

See [selection logic](../../studio/src/selection.ts) and [its tests](../../studio/src/selection.test.ts).

A shared link resolves dimensions against the newest matching publication. Record `version` and `choice_id` separately if you need an exact historical query.
