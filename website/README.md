# AxonX documentation

Install Node.js 22.13 or later. Run these commands in `website/`.

```sh
npm ci
npm run build
npm run preview
```

Open the printed URL under `/AxonX/`. Use `npm run dev` to build the current sources and open a local preview server. Rerun `npm run build` after editing Markdown to refresh the content and run the link checks. `npm test` verifies an existing build.

[Navigation](navigation.mjs) lists paired English and Chinese guides. [The site builder](build.mjs) uses [FlowLLM’s documentation package](https://github.com/FlowLLM-AI/flowllm/tree/main/website/theme) for the page layout, links, local search and diagrams. The site owns the A158 [walkthrough](landing.mjs), heading anchors and extensionless routes. Update the exact package version and lockfile together. The static preview serves `dist/` at the GitHub Pages base path. Keep drawings in English with a transparent canvas. The navigation, README and Studio share the [wordmark](../studio/public/axonx-logo.svg). Keep the standalone [icon](../studio/public/axonx-icon.svg) and the mark embedded in the [research diagram](../docs/figure/axonx-research.svg) in sync. The [Studio build](../studio/README.md) is independent.

Preview both languages and themes at phone, tablet and desktop widths. Follow each tab from the homepage, check the active sidebar, search for A158 and open a diagram. The navigation should stay in place and the full diagram should fit before zooming.

On a pull request the [workflow](../.github/workflows/docs.yml) runs the checks. A successful build on main publishes only `website/dist/`. The site never reads a research workspace.
