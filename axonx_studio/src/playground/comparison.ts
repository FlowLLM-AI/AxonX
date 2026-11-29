import { taskDirectory } from "../shared/lib/tasks";
import type { TaskMetadata } from "../shared/api/contracts";
import type { WorkspacePreview } from "../shared/api/workspace";
import { json, taskStatus } from "./data";

export function seedNightly(
  tasks: Map<string, TaskMetadata>,
  files: Map<string, WorkspacePreview>,
) {
  const parent = taskStatus("compare", "compare#playground_compare#demo");
  parent.report_kind = "compare_pipeline";
  parent.input_params = {
    task_name: "demo",
    trade_date: "2026-01-05",
    pipelines: {
      "0945": [{ task_name: "morning", train: { reg_name: "a_stock_train" } }],
      "1445": [
        {
          task_name: "nightly",
          train: { reg_name: "a_stock_train" },
          predict: { reg_name: "a_stock_predict" },
          portfolio: { reg_name: "a_stock_portfolio" },
          compare: { reg_name: "a_stock_prediction_compare" },
        },
        {
          task_name: "missing",
          etl: [
            { reg_name: "v1_merge", params: {} },
            { reg_name: "v1_feature", params: {} },
          ],
          train: { reg_name: "v1_train", params: {} },
          predict: { reg_name: "v1_predict", params: {} },
          portfolio: {
            reg_name: "v1_portfolio",
            params: {
              universes: [{ kind: "all" }],
              top_ns: [10],
              holding_days: 10,
            },
          },
          compare: { reg_name: "a_stock_prediction_compare", params: {} },
        },
      ],
    },
  };
  const template = tasks
    .get("online#playground_online#demo")!
    .steps.find((step) => step.parent)!;
  const step = (
    name: string,
    group: string,
    state: typeof template.state,
    error = "",
  ) => ({
    ...template,
    name,
    label: name.split(":").at(-1)!,
    group,
    state,
    phase: "",
    completed: null,
    total: null,
    metrics: {},
    files: {},
    error,
    scheduled_at: null,
    deadline: null,
  });
  const download = taskStatus("api", "api#tushare_mins#nightly");
  const etl = taskStatus("etl", "etl#a_stock_etl#nightly");
  const comparison = taskStatus(
    "analysis",
    "analysis#a_stock_prediction_compare#nightly",
  );
  comparison.report_kind = "online";
  comparison.input_params.upstream_task_ids = [etl.task_id];
  comparison.output_params = {
    comparisons: [
      {
        key: "20260105/1445",
        status: "different",
        reason: "source_data_revised",
        metrics: {
          max_abs_diff: 0.0012,
          stages: Object.fromEntries(
            [
              "features",
              "market",
              "predictions",
              "ranking",
              "signals",
              "orders",
              "positions",
              "trades",
              "daily",
            ].map((key) => [
              key,
              {
                consistent: key !== "predictions",
                schema_equal: true,
                keys_equal: true,
                offline_rows: 5100,
                online_rows: 5100,
                mismatches: key === "predictions" ? { pred: 2 } : {},
                max_absolute_error:
                  key === "predictions" ? { pred: 0.0012 } : {},
              },
            ]),
          ),
        },
      },
    ],
  };
  const record = (task: TaskMetadata, node_name: string) => ({
    node_name,
    reg_name: task.task_id.split("#")[1],
    child_task_id: task.task_id,
    started_at: task.started_at,
    attempt: 1,
    state: task.state,
    exit_code: 0,
    error: "",
  });
  parent.children = [
    record(download, "tushare_mins"),
    record(etl, "nightly-1445-a_stock_etl"),
    record(comparison, "nightly-1445-a_stock_prediction_compare"),
  ];
  parent.steps = [
    step("download", "download", "done"),
    ...["nightly", "missing"].flatMap((model) =>
      ["etl", "online_source", "prediction", "portfolio", "comparison"].map(
        (stage) =>
          step(
            `${model}-1445:${stage}`,
            `${model}-1445`,
            model === "missing" && stage !== "etl" ? "skipped" : "done",
            model === "missing" && stage !== "etl"
              ? "online_source_unavailable"
              : "",
          ),
      ),
    ),
  ];
  parent.steps.find((item) => item.name === "nightly-1445:etl")!.phase =
    "rebuilt";
  const backtest = tasks.get("backtest#playground_backtest#demo")!;
  const output = structuredClone(backtest.output_params);
  for (const artifact of Object.values(
    output.artifacts as Record<string, { path: string }>,
  )) {
    const preview = files.get(
      `${taskDirectory(backtest.task_id)}/${artifact.path}`,
    )!;
    artifact.path = `outputs/1445/nightly/backtest/${artifact.path}`;
    files.set(`${taskDirectory(parent.task_id)}/${artifact.path}`, preview);
  }
  parent.steps.push(
    ...["history_prediction", "history_portfolio", "backtest"].map((stage) =>
      step(`nightly-1445:${stage}`, "nightly-1445", "done"),
    ),
  );
  parent.output_params = {
    pipelines: {
      "0945": {
        morning: {
          status: "done",
          comparison: {
            status: "skipped",
            reason: "online_source_unavailable",
          },
        },
      },
      "1445": {
        nightly: {
          status: "done",
          backtest: {
            status: "done",
            start_date: 20260105,
            end_date: 20260327,
            task_id: backtest.task_id,
            input_sources: backtest.input_sources,
            output_params: output,
          },
        },
        missing: { status: "done" },
      },
    },
  };
  for (const task of [parent, download, etl, comparison]) {
    task.output_params.artifacts = {};
    task.reg_name = task.task_id.split("#")[1];
    tasks.set(task.task_id, task);
    files.set(`${taskDirectory(task.task_id)}/metadata.json`, json(task));
  }
  const online = tasks.get("inference#playground_online#demo")!.output_params
    .report as import("../features/operations/report").StockOnlineReport;
  const portfolios = online.commit.protocol.report.portfolios;
  const stocks = Array.from({ length: 32 }, (_, index) => ({
    code: `DEMO${String(index + 1).padStart(3, "0")}`,
    name: `Synthetic ${index + 1}`,
    rank: index + 1,
    score: (32 - index) / 100,
    std: 0,
    seeds: { seed_0: (32 - index) / 100 },
  }));
  const offline = stocks
    .map((row, index) => ({
      ...row,
      score:
        index === 0
          ? stocks[11].score
          : index === 11
            ? stocks[0].score
            : row.score,
    }))
    .sort((a, b) => b.score - a.score)
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      seeds: { seed_0: row.score },
    }));
  const universes = Object.fromEntries(
    Object.values(portfolios).map((identity) => {
      const universe = identity.universe as { kind: string };
      const pool = (rows: typeof stocks) =>
        rows
          .filter(
            (row) => universe.kind === "all" || Number(row.code.slice(4)) > 10,
          )
          .map((row, index) => ({ ...row, rank: index + 1 }));
      const snapshot = (rows: typeof stocks) => ({ count: rows.length, rows });
      return [
        JSON.stringify(universe),
        {
          version: 1,
          key: "20260105/1445",
          std_ddof: 0,
          absolute_tolerance: 1e-6,
          relative_tolerance: 1e-6,
          universe,
          score_selection: identity.score_selection,
          scopes: {
            all: { online: snapshot(stocks), offline: snapshot(offline) },
            buyable: {
              online: snapshot(pool(stocks)),
              offline: snapshot(pool(offline)),
            },
          },
        },
      ];
    }),
  );
  const stages = Object.fromEntries(
    Object.keys(portfolios).map((key) => [
      key,
      Object.fromEntries(
        ["ranking", "targets", "positions", "orders", "daily"].map((name) => [
          name,
          { consistent: name !== "ranking", offline_rows: 10, online_rows: 10 },
        ]),
      ),
    ]),
  );
  const data = {
    version: 2,
    key: "20260105/1445",
    portfolios,
    universes,
    stages,
  };
  const artifact = {
    path: "top_comparisons.json",
    size: JSON.stringify(data).length,
    revision: "1:1",
  };
  (
    comparison.output_params.comparisons as {
      artifacts?: Record<string, typeof artifact>;
    }[]
  )[0].artifacts = { top_comparison: artifact };
  comparison.output_params.artifacts = { top_comparison: artifact };
  files.set(
    `${taskDirectory(comparison.task_id)}/${artifact.path}`,
    json(data),
  );
  files.set(
    `${taskDirectory(comparison.task_id)}/metadata.json`,
    json(comparison),
  );
}
