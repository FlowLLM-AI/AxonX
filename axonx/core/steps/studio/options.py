from reme.app import register

from .base import StudioStep


@register("list_studio_options_step")
class ListStudioOptionsStep(StudioStep):
    def query(self, request):
        return self.reader.catalog()
