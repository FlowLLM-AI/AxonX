"""New signals follow the loaded configuration. Closing work follows published signals."""

import os

from pydantic import Field
from reme.app import Settings, register

from ...result.local import catalog, identity, prepared
from ...schedule.calendar import market, minute_slots
from ...schedule.calendar import sessions as trading_days
from ...schedule.storage import complete
from ...schema.report import Slot
from .base import BaseDailyPlanner


class Resources(Settings):
    cpu: int = Field(default=1, gt=0)
    gpu: int = Field(default=0, ge=0)


class PlannerSettings(Settings):
    capacity: Resources = Field(default_factory=lambda: Resources(cpu=os.cpu_count() or 1))
    resources: dict[str, Resources] = Field(default_factory=dict)
    signal_minutes: int = Field(default=10, ge=1, le=1440)
    close_start: Slot = "0000"
    close_end: Slot = "2359"
    nightly_after: Slot = "0000"


@register("local")
class LocalDailyPlanner(BaseDailyPlanner):
    settings_model = PlannerSettings

    def pending(self, now, targets, active, schedule=None):
        """Charge unfinished tasks and this tick's accepted candidates to the same budget."""
        cpu = self.settings.capacity.cpu
        gpu = self.settings.capacity.gpu
        resources = self.settings.resources
        default = Resources()
        running = {}
        for row in active:
            cost = resources.get(row["name"], default)
            cpu -= cost.cpu
            gpu -= cost.gpu
            if schedule and row["owner"] == schedule:
                running.setdefault(row["name"], []).append(row["args"])
        if cpu <= 0:
            return []
        selected = []
        for stage, args in self.candidates(now, targets):
            name = targets[stage]
            if name in running:
                # An unfinished task already consumed its budget, including after Worker restart.
                model = self.app.registry.get("task", name).input_model
                if model.model_validate(args).model_dump(mode="json") in running[name]:
                    continue
            cost = resources.get(name, default)
            if cost.cpu <= cpu and cost.gpu <= max(gpu, 0):
                selected.append((stage, args))
                cpu -= cost.cpu
                gpu -= cost.gpu
        return selected

    def candidates(self, now, targets):
        settings = self.settings
        paths = self.paths
        day = now.strftime("%Y%m%d")
        clock = now.strftime("%H%M")
        signals = []
        if "online" in targets:
            for model in getattr(settings, "models", ()):
                for slot in model.slots:
                    delay = (now.hour - int(slot[:2])) * 60 + now.minute - int(slot[2:])
                    if 0 <= delay < settings.signal_minutes:
                        signals.append((model.family, model.batch, slot))
            if not signals:
                return []
        elif not settings.close_start <= clock <= settings.close_end:
            return []

        store = market(paths, self.app.settings.market_root)
        if int(day) not in trading_days(store.snapshot(["trade_cal"])):
            return []

        def request(stage, family, batch, slot):
            return stage, {"family": family, "batch": batch, "slot": slot, "day": int(day)}

        entries = {identity(r): r for r in catalog(paths.workspace, day=day)}
        results = []
        if signals:
            for slot in sorted({s for _, _, s in signals}):
                pending = [
                    request("online", family, batch, slot)
                    for family, batch, time in signals
                    if time == slot and (family, batch, slot, "online", day) not in entries
                ]
                if pending and all(store.info("rt_min_" + s, int(day)) for s in minute_slots(slot)):
                    results.extend(pending)
            return results

        closed = all(store.info(k, int(day)) for k in ("daily", "stk_mins_1min", "adj_factor"))
        ready = None
        for (family, batch, slot, view, _), live in entries.items():
            if view != "online" or not live.get("slots"):
                continue
            comparison = entries.get((family, batch, slot, "comparison", day))
            if not comparison:
                if closed:
                    results.append(request("compare", family, batch, slot))
                continue
            key = family, batch, slot, "backtest", day
            if clock < settings.nightly_after or key in entries or not complete(live, entries):
                continue
            if ready is None:
                ready = prepared(paths.workspace, targets["nightly"], day)
            # If a process exited before the final commit, one retry can publish the complete group.
            recover = slot == live["slots"][0] and all(
                (family, batch, s, "backtest", day) in ready for s in live["slots"]
            )
            if key not in ready or recover:
                results.append(request("nightly", family, batch, slot))
        return results
