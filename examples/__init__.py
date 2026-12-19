import axonx

from . import signal


class App(axonx.Application):
    spec = axonx.AppSpec("signal", "1.0.0", axonx.DEFAULTS)
    modules = (*axonx.Application.modules, signal)
