// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { seed } from "../../playground/fixtures";
import { createPlayground } from "../../playground/runtime";
import { AxonXClient, configureClient } from "../../shared/api/client";
import { CommitReport } from "./CommitReport";
import ReportPage from "./ReportPage";
import type { ArtifactTableCache } from "./artifactCache";
import { parseHistory, parseStockReport } from "./report";

vi.mock("../research/backtest/BacktestChart", () => ({
  BacktestChart: ({ rows }: { rows: unknown[] }) => (
    <div data-chart-rows={rows.length} />
  ),
}));
let root: Root;
let container: HTMLDivElement;
const taskId = "inference#playground_online#demo";
const click = async (text: string) => {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>("button"),
  ].find((item) => item.textContent === text);
  expect(button).toBeDefined();
  await act(async () => button!.click());
};
beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  configureClient(new AxonXClient(createPlayground(), false));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  configureClient(new AxonXClient());
});

it.each(
  ["en", "zh"].flatMap((language) =>
    ["light", "dark"].map((theme) => [language, theme]),
  ),
)(
  "shows daily signals, portfolio, performance and the producing execution in %s / %s",
  async (language, theme) => {
    await i18n.changeLanguage(language);
    document.documentElement.dataset.theme = theme;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });
    await act(async () =>
      root.render(<ReportPage taskId={taskId} onOpenTask={vi.fn()} />),
    );
    expect(container.textContent).toContain("Synthetic 2");
    expect(container.textContent).toContain(i18n.t("portfolio.score"));
    expect(container.querySelectorAll("tbody tr")).toHaveLength(5);
    await act(async () =>
      container
        .querySelector<HTMLInputElement>('input[type="checkbox"]')!
        .click(),
    );
    expect(container.querySelectorAll("tbody tr")).toHaveLength(25);
    await click(i18n.t("onlineReport.tabs.portfolio"));
    expect(container.textContent).toContain(i18n.t("onlineReport.simulated"));
    expect(container.textContent).toContain(
      i18n.t("onlineReport.values.not_buyable"),
    );
    await click(i18n.t("onlineReport.tabs.performance"));
    expect(container.querySelectorAll("[data-chart-rows]")).toHaveLength(3);
    expect(container.textContent).toContain(
      i18n.t("onlineReport.labelsPending"),
    );
    await click(i18n.t("onlineReport.tabs.history"));
    expect(container.querySelectorAll(".online-revision")).toHaveLength(12);
    expect(container.textContent).not.toContain(
      i18n.t("onlineReport.superseded"),
    );
    await click(i18n.t("onlineReport.tabs.runtime"));
    expect(container.textContent).toContain(i18n.t("onlinePipeline.windows"));
  },
);

it("rejects corrupt history, incomplete reports and unsafe artifact paths", () => {
  const parsed = parseStockReport(
    seed().tasks.get(taskId)!.output_params.report,
  );
  const invalid = structuredClone(parsed);
  invalid.commit.artifacts.rankings.path = "../escape.parquet";
  expect(() => parseStockReport(invalid)).toThrow();
  delete invalid.commit.artifacts.rankings;
  expect(() => parseStockReport(invalid)).toThrow("Missing online artifact");
  expect(() =>
    parseHistory({
      version: 1,
      kind: "online_history",
      task_type: "inference",
      strategy_identity: "a".repeat(64),
      commits: [parsed.commit, parsed.commit],
    }),
  ).toThrow("Invalid online revisions");
});

it("uses the daily publication from producer metadata instead of an unrelated lifecycle summary", async () => {
  const transport = createPlayground();
  configureClient(
    new AxonXClient(async (url, init) => {
      const response = await transport(url, init);
      if (url === "/jobs/status") {
        const payload = await response.json();
        const report = payload.answer.output_params.report;
        if (report) {
          report.commit = {
            ...report.commit,
            commit_id: "f".repeat(32),
            revision: 1,
          };
        }
        return new Response(JSON.stringify(payload), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return response;
    }, false),
  );
  await act(async () =>
    root.render(<ReportPage taskId={taskId} onOpenTask={vi.fn()} />),
  );
  expect(
    container.querySelector<HTMLSelectElement>(
      ".online-report-toolbar select:nth-of-type(1)",
    )?.value,
  ).not.toBe("f".repeat(32));
  expect(
    container.querySelectorAll(".online-report-toolbar select"),
  ).toHaveLength(1);
  await click(i18n.t("onlineReport.tabs.history"));
  expect(
    container.querySelector(".online-revision.active")?.textContent,
  ).toContain("r1");
  expect(
    container.querySelector(".online-revision.active")?.textContent,
  ).not.toContain("f".repeat(32));
});

it("rejects conflicting report settings and invalid signal dates", () => {
  const report = parseStockReport(
    seed().tasks.get(taskId)!.output_params.report,
  );
  const conflicting = structuredClone(report);
  Object.assign(conflicting, { portfolio: { holding_days: 100 } });
  expect(() => parseStockReport(conflicting)).toThrow(
    "Invalid stock online report",
  );
  const invalid = structuredClone(report);
  invalid.commit.trade_date = "20260230";
  expect(() => parseStockReport(invalid)).toThrow("Invalid online commit");
});

it("rejects the former online signals protocol", () => {
  const report = parseStockReport(
    seed().tasks.get(taskId)!.output_params.report,
  );
  const invalid = structuredClone(report) as unknown as Record<string, unknown>;
  delete (invalid.commit as { protocol: { report: Record<string, unknown> } })
    .protocol.report.signals_format;
  expect(() => parseStockReport(invalid)).toThrow();
});

it("reads the selected published universe instead of recomputing a browsing pool", async () => {
  const commit = parseStockReport(
    seed().tasks.get(taskId)!.output_params.report,
  ).commit;
  const key = Object.keys(commit.protocol.report.portfolios).find(
    (key) =>
      (commit.protocol.report.portfolios[key].universe as { kind: string })
        .kind === "index",
  )!;
  const cache = {
    outcomes: vi.fn(async () => ({ labels: [], diagnostics: [] })),
    signals: vi.fn(async () => [
      {
        target_rank: 1,
        is_portfolio_candidate: true,
        ts_code: "INDEX",
        pred: 7,
      },
    ]),
  } as unknown as ArtifactTableCache;
  const render = () => (
    <CommitReport
      commit={structuredClone(commit)}
      cache={cache}
      tab="signal"
      portfolioKey={key}
      onPortfolioChange={() => {}}
    />
  );
  await act(async () => root.render(render()));
  await act(async () => root.render(render()));
  expect(
    container.querySelector('select[data-portfolio-field="universe"]')
      ?.textContent,
  ).toContain(i18n.t("onlineReport.pools.hs300"));
  expect(container.querySelector("tbody")?.textContent).toContain("INDEX");
  expect(cache.signals).toHaveBeenLastCalledWith(
    expect.anything(),
    commit.protocol.report.portfolios[key],
    expect.any(AbortSignal),
  );
});

it.each(["en", "zh"])(
  "limits incomplete evaluation notices to evaluation views in %s",
  async (language) => {
    await i18n.changeLanguage(language);
    const commit = parseStockReport(
      seed().tasks.get(taskId)!.output_params.report,
    ).commit;
    commit.protocol.report.evaluation_status = "incomplete_market_data";
    commit.protocol.report.missing_dates = [commit.trade_date];
    const cache = {
      ledger: vi.fn(async () => []),
      signals: vi.fn(async () => []),
    } as unknown as ArtifactTableCache;
    await act(async () =>
      root.render(
        <CommitReport
          commit={commit}
          cache={cache}
          tab="signal"
          portfolioKey=""
          onPortfolioChange={() => {}}
        />,
      ),
    );
    expect(container.textContent).not.toContain(
      i18n.t("onlineReport.incomplete"),
    );
    await act(async () =>
      root.render(
        <CommitReport
          commit={commit}
          cache={cache}
          tab="portfolio"
          portfolioKey=""
          onPortfolioChange={() => {}}
        />,
      ),
    );
    expect(container.textContent).toContain(i18n.t("onlineReport.incomplete"));
    expect(container.textContent).toContain(commit.trade_date);
  },
);

it.each(["en", "zh"])(
  "shows previous outcomes directly beside today's forecast and loads its frozen stocks on demand in %s",
  async (language) => {
    await i18n.changeLanguage(language);
    await act(async () =>
      root.render(<ReportPage taskId={taskId} onOpenTask={vi.fn()} />),
    );
    const panel = container.querySelector(".prediction-outcomes")!;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain(
      i18n.t("onlineReport.previousOutcomes"),
    );
    expect(panel.querySelector("tbody")).toBeNull();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(5);
    await click(i18n.t("onlineReport.showPreviousStocks"));
    expect(panel.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(panel.querySelector("tbody tr")?.textContent).toContain("0.3000");
    expect(panel.querySelector("tbody tr")?.textContent).not.toContain(
      "0.3010",
    );
    expect(panel.querySelector("tbody tr")?.textContent).toContain(
      i18n.t("onlineReport.labelStatuses.valid"),
    );
    expect(container.querySelector(".prediction-title")?.textContent).toContain(
      "2026-01-05",
    );
    await click(i18n.t("onlineReport.hidePreviousStocks"));
    expect(panel.querySelector<HTMLElement>("[hidden]")).not.toBeNull();
  },
);

it("keeps forecast rows visible when outcome artifacts cannot be read", async () => {
  const commit = parseStockReport(
    seed().tasks.get(taskId)!.output_params.report,
  ).commit;
  const cache = {
    signals: vi.fn(async () => [
      {
        trade_date: commit.trade_date,
        trade_time: commit.trade_time,
        ts_code: "FROZEN",
        target_rank: 1,
        is_portfolio_candidate: true,
        pred: 0.7,
      },
    ]),
    outcomes: vi.fn(async () => {
      throw new Error("Settlement source is unavailable");
    }),
  } as unknown as ArtifactTableCache;
  await act(async () =>
    root.render(
      <CommitReport
        commit={commit}
        cache={cache}
        tab="signal"
        portfolioKey={Object.keys(commit.protocol.report.portfolios)[0]}
        onPortfolioChange={() => {}}
      />,
    ),
  );
  expect(container.querySelector("tbody")?.textContent).toContain("FROZEN");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    i18n.t("onlineReport.outcomesUnavailable"),
  );
});
