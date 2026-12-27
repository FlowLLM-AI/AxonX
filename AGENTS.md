# AxonX development

- Write comments and docstrings in English by default, including comments in configuration files, tests, scripts and documentation examples.
- Use English for all text in images, including SVG titles, descriptions, labels, charts and badges. Apply this rule to generated images in every language edition.

- Import framework contracts from `reme.app`. Declare strategies under `axonx.plugins` and select them in configuration.
- Keep host code, examples, generated assets and docs independent of private plugins and deployments. Default startup selects the A158 sample. The Studio preset also works with no strategy enabled.
- Build Studio before installing from source or building a wheel. Edit `studio/src` and `studio/public`, then regenerate `axonx/static` through the [Studio build](studio/README.md).
- Use the [code map](docs/en/code-layout.md) and [protocol examples](docs/en/task-protocol.md) for implementation. The [design preview](docs/studio-design.md) is a standalone mock. Keep real Studio behavior and link formats in the Studio README.
- Keep local data under `.axonx/` or outside the checkout. Install `python -m pip install -e ".[dev]"` and run `python -m pytest -q` and `ruff check axonx tests`. Run `npm test` and `npm run build` from `studio/` for UI changes. Use synthetic inputs and temporary workspaces in tests.

- Keep README.md and README_ZH.md in sync. Pair guides under docs/en and docs/zh. Update [site navigation](website/navigation.mjs) with each page and run the [site checks](website/README.md) before publishing.
