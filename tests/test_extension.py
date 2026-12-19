import asyncio
from types import SimpleNamespace

from examples import App
from examples.signal import Signals


def test_extension(tmp_path):
    async def run():
        async with App(workspace_dir=str(tmp_path)) as app:
            task = app.registry.backends("task")["rank_signals"]
            ctx = SimpleNamespace(paths=app.paths, check_cancelled=lambda: None)
            args = Signals(batch="demo", day="20261218", scores={"B": 0.1, "A": 0.4})
            entry = await task().run(ctx, args)
            assert (tmp_path / "research/example/demo/1500").is_dir()
            assert (await app.call("result_catalog")).answer == [entry]
            selection = dict(version=entry["version"], pool="all", top=5, ema=0)
            response = await app.call("online_result", **selection)
            assert [r["ts_code"] for r in response.answer["rows"]] == ["A", "B"]
            assert not (await app.call("comparison_result", **selection)).success

    asyncio.run(run())
