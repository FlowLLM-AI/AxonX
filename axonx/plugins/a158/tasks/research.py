from reme_app import register

from axonx.core.tasks import ResearchTask


@register("a158_research")
class A158ResearchTask(ResearchTask):
    recipe = "axonx.plugins.a158:research.yaml"
