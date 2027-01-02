"""The host budgets submitted tasks. The strategy selects eligible work."""

import os
from abc import ABC, abstractmethod

from pydantic import Field
from reme_app import BaseComponent, Settings


class Resources(Settings):
    cpu: int = Field(default=1, gt=0)
    gpu: int = Field(default=0, ge=0)


class PlannerSettings(Settings):
    capacity: Resources = Field(default_factory=lambda: Resources(cpu=os.cpu_count() or 1))
    resources: dict[str, Resources] = Field(default_factory=dict)


class BaseDailyPlanner(BaseComponent, ABC):
    component_type = "daily_planner"
    settings_model = PlannerSettings

    @abstractmethod
    def candidates(self, now, targets):
        """Yield (stage, request) pairs in priority order."""

    def pending(self, now, targets, active, schedule=None):
        budget = self.settings.capacity
        cpu, gpu = budget.cpu, budget.gpu
        resources = self.settings.resources
        default = Resources()
        seen = []
        for row in active:
            cost = resources.get(row["name"], default)
            cpu -= cost.cpu
            gpu -= cost.gpu
            seen.append((row["name"], row["args"]))
        selected = []
        if cpu <= 0:
            return selected
        for stage, args in self.candidates(now, targets):
            name = targets[stage]
            model = self.app.registry.get("task", name).input_model
            request = model.model_validate(args).model_dump(mode="json")
            cost = resources.get(name, default)
            if (name, request) in seen or cost.cpu > cpu or cost.gpu > max(gpu, 0):
                continue
            selected.append((stage, request))
            seen.append((name, request))
            cpu -= cost.cpu
            gpu -= cost.gpu
        return selected
