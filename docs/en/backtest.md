# Audit a backtest

## Check the cutoff before the chart

A158 uses daily inputs at 15:00. [Training](../../axonx/plugins/a158/tasks/train/model.py) requires a valid finite label and an eligible security. The label target must fall **strictly before** `cutoff`. A signal dated before the cutoff can still be excluded if its outcome becomes known too late. At least three eligible sessions must remain.

The [target](../../axonx/plugins/a158/tasks/etl/labels.py) uses the same signal time on the next open session. A missing quote does not shift the target to a later session. Prediction and simulation begin on or after `cutoff`.

## Follow a score into a pool

[Portfolio construction](../../axonx/plugins/a158/tasks/portfolio.py) first filters buyable securities. The `all` and `hs300` pools share the scores. A positive index weight is required for the latter. Within a pool and date, scores sort descending and the security code breaks ties ascending. Keep the pool fixed when comparing two Top N choices.

## Reconcile the account

The [simulator](../../axonx/plugins/a158/tasks/backtest/simulation.py) starts with one unit of cash. It adjusts the shares for corporate actions and waits for a sellable quote before exiting. The example deducts a simplified 0.05% buy fee and 0.15% sell fee. For a chosen date, add position values to remaining cash and compare the total to net value. Trace a difference through prices, orders and fees.

This example uses a close-price execution assumption. It does not model order book depth or actual fill timing. For reproducibility, record the version, date range, pool and choice ID with the [query](queries.md).

After a purchase, the simulator first tries to sell on the next session with an eligible quote. Sales precede purchases. A stock that remains in the selected set can be sold and bought back on the same day, incurring both fees.
