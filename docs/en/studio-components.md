# Readers and schedules

[中文](../zh/studio-components.md)

[LocalStudioReader](../../axonx/plugins/studio/components/studio_reader/local.py) reads authorized workspaces and exposes display fields. Optional additional workspaces are relative to the current workspace. Keep private files outside the public projection.

## Scheduling

Managed jobs bind the [Core clock](../../axonx/core/schedule/clock.py) to an explicit plugin and stage-to-task map. A strategy planner proposes requests in priority order. The host validates requests, deducts active CPU and GPU allocations and skips duplicates. Studio and manual A158 runs need no planner.
