# Task ownership

[中文](../zh/architecture.md)

`AxonXApp` extends `reme_app.Application`. [Assembly](../../axonx/core/application.py) binds a registered name to its plugin, stage, implementation and dependency versions. A plugin can register several implementations of the same stage. Callers select one by its unique name.

## Execution

[Research](../../axonx/core/tasks/research.py) loads the plugin recipe, validates all overrides and submits the six stages in dependency order. Training reads a dataset. Prediction reads the selected dataset and model. Evaluation and selection independently consume scores and a dataset. Backtest reads selection and the corresponding dataset. A failed evaluation is visible even when backtesting succeeds.

## Reuse

The host resolves actual producers before matching inputs. It locks the computation, verifies committed files and records `reused_from` on a hit. Different execution IDs still represent separate requests. Set `force` on a single step to bypass reuse. Jobs, service configuration and business parameters have separate owners.
