# Audit a backtest

[中文](../zh/backtest.md)

## Check the cutoff before the chart

A158 uses daily inputs at 15:00. [Training](../../axonx/plugins/a158/strategy/model.py) requires a valid finite label and an eligible security. The label target must fall **strictly before** `cutoff`. A signal dated before the cutoff can still be excluded if its outcome becomes known too late. At least three eligible sessions must remain.

The [target](../../axonx/plugins/a158/data/labels.py) uses the same signal time on the next open session. A missing quote does not shift the target to a later session. Prediction and simulation begin on or after `cutoff`.

In the [synthetic run](workflow.md), `cutoff=20240429`. Thursday’s signal can qualify because its target lands on Friday. Friday’s signal targets Monday, April 29, so it fails the date check.

![Friday’s label lands exactly on the cutoff and misses the training window.](../figure/cutoff.svg)

## Follow a score into a pool

[Portfolio construction](../../axonx/plugins/a158/tasks/selection.py) first filters buyable securities. The `all` and `hs300` pools share the scores. A positive index weight is required for the latter. Within a pool and date, scores sort descending and the security code breaks ties ascending. Keep the pool fixed when comparing two Top N choices.

## Reconcile the account

The [simulator](../../axonx/plugins/a158/strategy/simulation.py) starts with one unit of cash. Follow a session in this order.

1. Update prices and adjust shares using the adjustment factor. Keep the previous valuation when a quote is missing.
2. Attempt to sell from the next session after a purchase. A sale credits `amount - fee` with a 0.15% fee.
3. Walk the first N rankings. Skip holdings and ineligible purchases. A buy costs `amount + fee` with a 0.05% fee. A stock can sell and re-enter on the same day, incurring both fees.

[Query an account](queries.md) for one date and compare `cash + sum(positions.value)` with that day's `net_value`. Record the producing task, date and choice ID. The example assumes close-price fills and omits order book depth and actual execution timing.
