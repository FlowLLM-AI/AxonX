"""A per-call view of published sessions. No mutable service state."""

from ..result.local import batch, catalog, identity
from ..result.storage import locate

VIEWS = {"online": "online", "compare": "comparison", "nightly": "backtest"}


def verified(live, comparison):
    return bool(
        live
        and comparison
        and comparison["online_version"] == live["version"]
        and comparison["model_version"] == live["model_version"]
    )


def complete(live, entries):
    """Every expected slot needs a matching live result and a verified comparison."""
    family, name, day = batch(live)
    originals = [r for r in entries.values() if r["view"] == "online" and batch(r) == batch(live)]
    return len(originals) == len(live["slots"]) and all(
        row.get("slots") == live["slots"]
        and verified(row, entries.get((family, name, row["slot"], "comparison", day)))
        for row in originals
    )


class Sessions:
    def __init__(self, workspace, plan):
        self.workspace = workspace
        self.signal = plan.family, plan.batch, plan.slot
        self.entries = {identity(r): r for r in catalog(workspace, signal=self.signal[:2])}

    def entry(self, day, stage):
        return self.entries.get((*self.signal, VIEWS[stage], str(day)))

    def data(self, day, stage):
        entry = self.entry(day, stage)
        if not entry:
            raise ValueError(f"Missing {stage} for {day}")
        return locate(self.workspace, entry) / "artifacts"
