# AxonX documentation

Install Node.js 22.13 or later. Run these commands in `website/`.

```sh
npm ci
npm run build
npm run preview
```

Open the printed URL under `/AxonX/`. Use `npm run dev` for theme work. Rerun `npm run build` after editing Markdown to refresh the content and run the link checks. `npm test` verifies an existing build.

[Navigation](navigation.mjs) lists paired English and Chinese guides. [The preparation script](prepare.mjs) resolves relative links from those sources, copies the selected diagrams and builds an isolated input directory. Keep drawings in English. The [Studio build](../studio/README.md) is independent.

On a pull request the [workflow](../.github/workflows/docs.yml) runs the checks. A successful build on main publishes only `website/dist/`. The site never reads a research workspace.
