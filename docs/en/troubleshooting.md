# Troubleshooting

[中文](../zh/troubleshooting.md)

## Missing tasks

Check the installed wheel and plugin selection. Verify that the recipe names match registered stages. A manually selected Studio instance can read committed results without loading a strategy.

## Empty account table

Check the workspace, task status, producer link and [commit record](../../axonx/core/result/local.py). Inspect the original producer after reuse. Missing or altered required files invalidate reuse. Correct the inputs and submit the affected stage again. Never edit receipts to mark a failed task successful.
