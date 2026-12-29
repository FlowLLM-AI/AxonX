"""Run the a158 research pipeline as one task."""

from reme_app import register

from axonx.core.tasks import OFFLINE, ResearchTask

from ..schema import Plan


@register("a158_research")
class A158ResearchTask(ResearchTask):
    input_model = Plan
    stages = tuple(f"a158_{stage}" for stage in OFFLINE)
