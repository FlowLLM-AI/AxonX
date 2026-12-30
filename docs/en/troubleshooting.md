# Troubleshoot by symptom

[中文](../zh/troubleshooting.md)

## Studio cannot connect

Start with `axonx health_check --url http://127.0.0.1:8081`. A connection failure points to the process or port. A 401 points to the token. If queries succeed but the page is missing after a source install, rebuild Studio before reinstalling. See [installation](quickstart.md).

## There is no research command

Compare `axonx plugin list` and `axonx task help`. A discovered package still needs to be selected. The `studio` preset alone has no strategy. For a research command, check that the manifest lists both the parent module and all five stage modules.

## A date query returns 422

For `day string_type` or `slot string_type`, preserve double quotes in the [CLI query](queries.md), as in `'day="20240429"'` or `'slot="1500"'`. A valid format with a mismatched version, choice or day returns 404.

## The task stopped

- ETL failed before training. Check [directory precedence and missing sessions](tushare.md).
- Too few eligible training days. Inspect the label target date and buyability filters [before the cutoff](backtest.md).
- Missing or conflicting producers. Keep the original workspace intact. Review `source.json`, then run a fresh batch when the plan has changed.

## A successful run is absent from the catalog

Check that the CLI and service resolve the same workspace. Then compare [run status with published versions](queries.md). The stages before backtest only produce private artifacts. A manifest alone cannot make a result visible. Never manufacture a commit record by hand.
