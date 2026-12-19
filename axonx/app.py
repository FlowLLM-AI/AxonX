"""The built-in application includes Alpha158 and the read-only Studio jobs."""

from flowllm import Application as FlowApplication
from flowllm import AppSpec, run_cli

from . import research, results, tasks

DEFAULTS = "axonx:builtin/default.yaml"


class Application(FlowApplication):
    spec = AppSpec("axonx", "1.0.0.dev1", DEFAULTS)
    modules = (research, results, tasks)


def main():
    run_cli(Application)
