# AxonX development

- Write comments and docstrings in English by default, including comments in configuration files, tests, scripts and documentation examples.
- Use English for all text in images, including SVG titles, descriptions, labels, charts and badges. Apply this rule to generated images in every language edition.

## Where changes belong

- Import framework contracts from `reme_app`. Keep `AxonXApp` responsible for host assembly. Register each `plugins/<name>/plugin.yaml` under `axonx.plugins`. Select plugins in application configuration. Keep Studio queries in `studio`, scheduling in `core/schedule` and strategy tasks in their own package. Put requests and settings in `schema/`, component contracts in `components/<kind>/base.py` and registrations in the modules that define the concrete classes.
- Keep host code, examples, generated assets and docs independent of private plugins and deployments. Default startup selects Studio and the A158 sample. The Studio preset also works with no strategy enabled.
- Build Studio before installing from source or building a wheel. Edit `studio/src` and `studio/public`, then regenerate `axonx/static` through the [Studio build](studio/README.md).
- Use the [code map](docs/en/code-layout.md) and [protocol examples](docs/en/task-protocol.md) for implementation. The [design preview](docs/studio-design.md) is a standalone mock. Keep real Studio behavior and link formats in the Studio README.

## Delivery

- Follow the [contribution guide](CONTRIBUTING.md) and run `pre-commit run --all-files`. For [Docker](docs/en/quickstart.md#docker), verify that Studio reads a synthetic task directory through a read-only mount.
- Keep local data under `.axonx/` or outside the checkout. Install `pip install -e ".[dev]"` and run `python -m pytest -q` and `ruff check axonx tests`. Run `npm test` and `npm run build` from `studio/` for UI changes. Use synthetic inputs and temporary workspaces in tests.
- Keep dependency versions in `pyproject.toml`. Link to it from guides instead of repeating version numbers.
- Keep each README and contribution guide in sync with its `_ZH.md` translation. Pair guides under docs/en and docs/zh. Update [site navigation](website/navigation.mjs) with each page and run the [site checks](website/README.md) before publishing.
