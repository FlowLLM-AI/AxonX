from abc import ABC, abstractmethod

from reme_app import BaseComponent


class BaseDailyPlanner(BaseComponent, ABC):
    component_type = "daily_planner"

    @abstractmethod
    def pending(self, now, targets, active, schedule=None):
        """Choose what may run now, accounting for accepted but unfinished work."""
