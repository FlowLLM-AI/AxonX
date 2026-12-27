from abc import ABC, abstractmethod

from flowllm import BaseComponent


class BaseStudioReader(BaseComponent, ABC):
    component_type = "studio_reader"

    @abstractmethod
    def catalog(self): ...

    @abstractmethod
    def task_runs(self, query): ...

    @abstractmethod
    def detail(self, selection): ...
