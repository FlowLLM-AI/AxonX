# Extending Studio

This page explains how to add pages, forms, or charts to the existing Studio. For backend Task, Step, and Job extensions, see the [development guide](../dev_guide.md). For a first run, see [getting started with Studio](../getting-started/studio.md).

## Development environment

Start the service from the repository root, then run the frontend in another terminal:

```bash
cd axonx_studio
npm ci
npm run dev
```

The complete development toolchain requires Node.js 22.13+ (22.x), 24.x, or 26+ to satisfy the locked Vite, ESLint, and Vitest dependencies. Vite listens on 4173 by default, and the development proxy connects to `http://127.0.0.1:1024` by default. Use `AXONX_DEV_SERVER` to point to another backend and restart Vite after changing it. The proxy covers `/health`, `/jobs`, `/upload`, `/mcp`, and `/proxy`.

`npm run build` performs TypeScript checks first, then outputs `dist`. Install the Python package with `pip install ./axonx_studio` from the repository root to let AxonX serve those assets. The development server provides hot updates.

Python models and `axonx/app/config/default.yaml` own the wire contracts. Run `npm run contracts:generate` after changing them, then `npm run contracts:check`. This updates `src/shared/api/contracts.ts` and `src/playground/job-contracts.json`; edit the Python sources rather than these generated files. The exported version also identifies the simulated machine.

If a mounted Studio build is removed while the service is running, page requests return `503` with a recovery message; missing asset requests return `404` or `503`. API routes remain available. Restore the build at the same path, or restart the service after changing the package installation path. This handles missing files before response headers are sent; it cannot replace a response whose transfer has already started.

## Directory responsibilities

| Location            | Responsibility                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `src/app`           | Hash routing, navigation, machine selection, page dispatch, and shared application state |
| `src/features`      | Business pages for execution, task records, Agent, research, and workspace               |
| `src/shared/api`    | Job requests, response unwrapping, SSE, and shared types                                 |
| `src/shared/schema` | JSON Schema field types and form-value conversion                                        |
| `src/shared/ui`     | Reusable components such as SchemaForm and panel dragging                                |
| `src/shared/hooks`  | Asynchronous loading, polling, and copy feedback                                         |
| `src/styles`        | Design variables, shell, and feature styles                                              |
| `src/locales`       | Chinese and English translation resources                                                |

Use `src/shared/ui/Select.tsx` for single-value dropdowns. `Select` preserves native option markup, change events and form validation; `Picker` accepts an option list for labelled toolbar controls. Both share the same themed menu, keyboard navigation and viewport-aware positioning in `styles/select.css`. Do not add visible native selects or duplicate menu implementations.

## Adding a page

Routes use `#<machineId>/<section>/<view>/<resource>`. For example, `#local/task-defs/catalog/demo` identifies the local demo execution form. `routeHash` encodes resource identifiers and `parseHash` decodes them; do not manually concatenate Task IDs containing `#`.

1. Create the page, necessary types, and API wrappers in `features/<feature>`.
2. Register the section and default view in `app/routes.ts`.
3. Add navigation entries in `app/navigation.ts`.
4. Connect page dispatch in `app/PageOutlet.tsx` and pass the selected machine.
5. Add user-visible text to both locales; keep the corresponding Chinese and English documentation in sync.

Distinguish page route state from temporary UI state. Shareable resource selections suit the Hash; expanded panels and loading progress belong in component state. Invalid sections return to the home page.

Navigation and page titles come from `src/locales/{zh,en}.json`; technical identifiers match routes, Tasks, and reports:

| Chinese entry | English entry         | Route section / view    | Data source                                               |
| ------------- | --------------------- | ----------------------- | --------------------------------------------------------- |
| 数据处理      | Data processing       | `etl/runs`              | Research artifacts with `task_type: etl`                  |
| 预测比对      | Prediction comparison | `operations/comparison` | Operation reports with `report_kind: compare_pipeline`    |
| 策略对比      | Strategy comparison   | `compare/strategies`    | Daily artifacts from two Tasks with `task_type: backtest` |

Data processing also labels Task type filters and dependency graphs. The shared ETL stage in Online prediction is labelled Shared data processing. Prediction comparison navigation and page titles share the `operations.comparison` translation key.

## Calling the backend

Call Jobs consistently through `axonx.invoke` in `shared/api/client.ts` or an existing feature API wrapper:

```typescript
const definitions = await axonx.invoke(
  "list_task_defs",
  {},
  { target: selectedMachine, signal: controller.signal },
);
```

The request body is `{ arguments, target }`, and the outer response is JobResponse. The client handles HTTP errors and `success: false` centrally; business pages receive the unwrapped `answer`. Return types should reflect the actual backend protocol. Do not hide protocol differences with forced type assertions.

Machine selection must carry through lists, details, execution, and file previews. Same-origin `/jobs` requests include the service token from browser settings; the backend resolves remote target addresses and credentials. See the [machine guide](../guides/deployment.md#remote-connections).

## Forms and real-time state

Prefer reusing SchemaForm. Integer and floating-point fields become numbers, enums decode from JSON values, array and object inputs use JSON, and empty optional fields are omitted. Optional Boolean fields without defaults are also omitted when off. The server remains responsible for final validation.

Pass AbortSignal to cancel stale requests. Reuse the shared `useRefresh` scheduler for polling and the SSE parser for long-task events. Completion of a Job call does not mean a background Task has finished. See [real-time events](../api/events.md) for the event protocol.

Agent tool cards show accumulated JSON argument fragments while input is streaming. A complete tool message updates the existing card with formatted input and clears the partial text, so commands remain visible during execution without waiting for the end-of-turn history reload.

Task details use four tabs with title icons: configuration, relations, run details (selected initially), and logs. Switching tabs preserves log and report controls. The shared async resource hook cancels obsolete requests and hides the previous selection when the Task or machine changes; late cancellation responses cannot reload an old selection. Run details show only steps for ordinary Tasks, including indented substeps; composite Tasks show only their direct child Tasks with status and navigation, using the latest invocation per node. Child details are opened in their own Task page. Business reports, quality, files and raw outputs are accessed through dedicated report pages. Consecutive completed steps with the same name are collapsed into an expandable count; completion follows step state, so a running step at 100% remains active. Running and failed steps remain individually visible. Each tab fills the remaining screen height and scrolls overflowing content internally; log lines retain their original formatting.

## Charts and files

Research pages read task artifacts. New calculations should follow explicit definitions and explain differences from plugin summaries. See the [research artifact reference](../reference/research-artifacts.md) for the sources of training curves, returns, holdings, and other fields. Missing files and empty data should have clear empty states.

Keep file previews workspace-relative. `/upload` provides temporary uploads and cleanup, not general downloads; obtain complete artifacts from the execution machine's workspace. Do not concatenate server absolute paths into public UI. On pages with multiple charts, handle container resize and release resources on component unmount.

`.log` and `.txt` files use the same plain-text preview. JSONL records are individually collapsible; only the first record on each page is expanded initially.

## Verification and submission

```bash
npm run test
npm run lint
npm run format:check
npm run build
```

Choose relevant tests for the changes. Existing tests cover routing, Schema value conversion, event parsing, and request unwrapping and can be extended. UI checks should at least cover English and Chinese, empty data, loading failures, long text, and narrow windows. Do not expose tokens, private sessions, task identifiers, or machine addresses in screenshots.

When updating user documentation, also add feature entry points, prerequisites, steps, and failure handling. Screenshots and SVGs use English, and screenshots must not contain credentials, private paths, or session content.

## Implementation references

- `axonx_studio/src/app/routes.ts`, `PageOutlet.tsx`, `navigation.ts`
- `axonx_studio/src/shared/api/client.ts`, `event.ts`
- `axonx_studio/src/shared/schema/values.ts`
- `axonx_studio/vite.config.ts`, `package.json`

## Static Playground

The website includes a standalone Studio at `/AxonX/playground/`. It uses the same pages, Job envelopes and SSE parser as the service-backed application. No Python service, database or LLM is involved. Securities and research results are synthetic. Agent replies are scripted.

```bash
npm ci
npm run dev:playground
# Open http://localhost:4173/AxonX/playground/
npm run build:playground
```

`DOCS_BASE` determines the mount prefix (default `/AxonX/`). The separate `dist-playground/` output leaves the ordinary `dist/` used by Python packaging untouched. The documentation build constructs and merges this output into its Pages artifact. Install dependencies in both `axonx_studio/` and `github-pages/` before building the website.

All requests, including streams, go through `AxonXClient.request`. The default transport calls same-origin HTTP; `main.tsx` injects `createPlayground()` before mounting in Playground mode. Authentication is disabled for this simulated client. Feature API wrappers do not branch on mode. Unknown Jobs, files and remote targets return explicit errors without network fallback.

`playground/fixtures.ts` creates a virtual workspace with an ETL → training → prediction → backtest chain, independent factor analysis from ETL, and two backtests. JSON table previews implement the existing Parquet preview protocol without shipping a Parquet decoder. Returns and summary metrics are generated from the same series.

`playground/runtime.ts` owns task and file state; `agent.ts` owns scripted sessions and tool messages; `stream.ts` owns event subscription cleanup; `catalog.ts` selects supported Jobs from the generated service schemas and supplies demo form defaults. Task IDs use `type#registration#instance`, registrations match metadata, and Agent sessions use UUIDs. Submitted commands advance while their CLI event connection is open; closing that connection stops the owned simulation, matching service-owned command cleanup. Closing a separate Task observation only releases its subscription. All states have unified metadata; successful runs add business artifacts. The `strategy` parameter selects synthetic results; `outcome` selects success or failure. No submitted configuration executes a real research algorithm.

Refresh or use **Reset demo** to recreate initial state. There is no persisted execution state. Tests exercise data contracts, pagination, lifecycle, deletion, stream cleanup, scripted conversations and network isolation. Verify both normal and Playground builds; the website verifier checks the merged Playground entry and asset paths.

## Application operations pages

`features/operations/pages.ts` defines groups by `reportKinds`: Online prediction uses `online_pipeline`/`online`, Prediction comparison uses `compare_pipeline`, and Data updates uses `data_update`. These pages read current Task metadata and reports; they do not expose scheduler control/history records. Add a `report_kind` in the producing Task and implement its typed report/artifact contract. Task lifecycle remains in the shared execution/detail views.

For the selected run, Predictions can display both the official report and an independent shadow ranking. Studio reads `operations/online-observations/<YYYYMMDD>/<HHMM>/<model>.json` through the workspace preview. It offers the source switch only when a `stock_shadow_v1` file matches the task ID, start time, trading day, signal time and model. The file supplies universe labels, EMA options, Top N choices, defaults and ranked stocks. Studio takes the first N entries in order and shows a dash for missing returns. The official report remains available when there is no shadow file.

Offline backtesting, online prediction and comparison share the rolling backtest view. Offline backtesting lists the latest results by time and opens 14:45 when available, otherwise the first slot. The rail shows net returns for the selected portfolio. The resource `rolling-HHMM` links to one slot. Slots are read-only and remain separate from ordinary task details and deletion. The optional `operations/rolling-backtest/latest.json` provides the latest complete version, sessions, model activation dates and choices. The view compares slots using `<version>/summary/<pool>-<ema>.json` and reads cumulative net returns and additive gross returns for each Top N from `<version>/<slot>/<pool>-<ema>.json`. It rejects incomplete curves and mixed versions. Selecting an older task still shows the latest complete backtest.

The online workbench allows an absent history manifest until the first signal is published. Use `preview_file` with `allow_missing: true` for that optional read; published or previously loaded histories remain required. Missing optional files return `null`; invalid paths, malformed content and read failures remain errors. Active stages and model failures replace the generic no-signal message. Completed stages omit duplicate phase labels, one-item counts and full progress bars. Revision notices appear once, and incomplete portfolio evaluation is shown in portfolio/performance views rather than the signal table.

Task execution lives in features/tasks/execution.ts and TaskExecution.tsx. It owns connections independently of page selection, calls cli argv, checks process outcomes, observes metadata and compares started_at. Keep these concerns separate from schema form editing and the selected navigation route.
