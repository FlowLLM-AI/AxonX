# Contributing to AxonX

[中文](CONTRIBUTING_ZH.md)

[Open an issue](https://github.com/FlowLLM-AI/AxonX/issues/new/choose) in English or Chinese. Start with the [synthetic A158 run](docs/en/workflow.md) and identify the first stage where the result differs. Keep tokens, licensed market data and private strategies out of examples and logs.

## Build Studio first

Use a fresh environment matching [pyproject.toml](pyproject.toml) and [Studio’s Node requirements](studio/package.json). In the repository root, run the following commands.

```sh
npm ci --prefix studio
npm run build --prefix studio
pip install -e ".[dev]"
```

Edit [Studio source](studio/src/) and [public assets](studio/public/). Rebuild before installing or packaging the host. The generated `axonx/static/` directory stays out of Git.

## Pick a focused check

| Change | Start here | Check |
| --- | --- | --- |
| A158 inputs, training or backtests | [Research workflow](docs/en/workflow.md) | `python -m pytest -q tests/test_a158.py` |
| Task records, reports or queries | [Task protocol](docs/en/task-protocol.md) | `python -m pytest -q tests/test_queries.py` |
| Scheduled runs | [Plugin guide](docs/en/plugins.md) | `python -m pytest -q tests/test_schedule.py` |
| Studio | [UI development](studio/README.md) | `npm test --prefix studio` and `npm run build --prefix studio` |
| Documentation | [Site guide](website/README.md) | `npm ci --prefix website` and `npm run build --prefix website` |
| Containers | [Local Docker](docs/en/quickstart.md#docker) | Open a synthetic run and verify that the task mount is read-only. |

Keep plugin-specific choices in the [plugin](axonx/plugins/). Changes to the public host should also work with `config=studio` alone. Pair English and Chinese examples. Include the commands and results in your pull request.

## Test and package

Use a clean build directory, then check that the wheel contains the same Studio files you built.

```sh
pre-commit run --all-files
python -m pytest -q
python -m build
python -m twine check --strict dist/*
python .github/scripts/check_distributions.py
```

[CI](.github/workflows/ci-python.yml) tests the installed wheel outside the checkout. A published [GitHub release](.github/workflows/release-python.yml) must use `v` followed by the [source version](axonx/_version.py). It attaches the tested wheel and source archive. PyPI publishing is off by default. To enable it for stable releases, maintainers configure a trusted publisher for `release-python.yml` with the `pypi` environment and set the repository variable `PUBLISH_TO_PYPI` to `true`.
