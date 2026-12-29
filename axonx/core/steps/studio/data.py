from reme_app import register

from ...schema import Selection
from .base import StudioStep


@register("get_studio_data_step")
class GetStudioDataStep(StudioStep):
    input_model = Selection

    def query(self, request):
        return self.reader.detail(request)
