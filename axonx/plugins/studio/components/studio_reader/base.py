from abc import ABC, abstractmethod

from reme_app import BaseComponent


class BaseStudioReader(BaseComponent, ABC):
    component_type = "studio_reader"

    @abstractmethod
    def catalog(self): ...

    @abstractmethod
    def task_runs(self, query): ...

    @abstractmethod
    def detail(self, selection): ...

    @abstractmethod
    def accounts(self, query): ...
