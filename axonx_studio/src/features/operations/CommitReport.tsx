import { Info } from "lucide-react";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import {
  dateInput,
  formatTableValue as display,
} from "../../shared/lib/format";
import { isRecord } from "../../shared/lib/values";
import { PortfolioSelector } from "../research/PortfolioSelector";
import { PortfolioTargets } from "../research/PortfolioTargets";
import type { ArtifactTableCache } from "./artifactCache";
import { Performance } from "./Performance";
import { PredictionOutcomes } from "./PredictionOutcomes";
import {
  type OnlineCommit,
  type OnlineHistory,
  type ReportTab,
} from "./report";
import { PortfolioLedger } from "../research/PortfolioLedger";

export function CommitReport({
  commit,
  cache,
  history,
  tab,
  portfolioKey: requestedKey,
  onPortfolioChange,
}: {
  commit: OnlineCommit;
  cache: ArtifactTableCache;
  history?: OnlineHistory | null;
  tab: ReportTab;
  portfolioKey: string;
  onPortfolioChange: (key: string) => void;
}) {
  const { t } = useTranslation();
  const settings = commit.protocol.report;
  const keys = Object.keys(settings.portfolios);
  const portfolioKey = keys.includes(requestedKey) ? requestedKey : keys[0];
  const identity = settings.portfolios[portfolioKey];
  const topN = Number(commit.protocol.report.portfolios[portfolioKey].top_n);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const roles =
        tab === "signal"
          ? ["signal"]
          : tab === "portfolio"
            ? ["positions", "orders", "trades", "daily", "signal"]
            : ["daily", "summary"];
      const tables = await Promise.all(
        roles.map(
          async (role) =>
            [
              role,
              role === "signal"
                ? await cache.signals(commit, identity, signal)
                : await cache.ledger(
                    commit,
                    history,
                    role,
                    signal,
                    portfolioKey,
                  ),
            ] as const,
        ),
      );
      return {
        tables: Object.fromEntries(tables),
      };
    },
    [cache, commit, history, tab, identity, portfolioKey],
  );
  const { data, error, reload } = useAsyncResource(load);
  const loadOutcomes = useCallback(
    (signal: AbortSignal) =>
      tab === "signal"
        ? cache.outcomes(commit, history, signal)
        : Promise.resolve(null),
    [cache, commit, history, tab],
  );
  const outcomes = useAsyncResource(loadOutcomes);
  if (error)
    return (
      <div className="error-state" role="alert">
        {error}
        <button onClick={() => void reload()}>
          {t("onlinePipeline.refresh")}
        </button>
      </div>
    );
  if (!data) return <div className="loading-state">{t("shell.loading")}</div>;
  const evaluation =
    isRecord(commit.protocol.backtest) &&
    isRecord(commit.protocol.backtest.params)
      ? commit.protocol.backtest.params
      : {};
  const tables = data.tables;
  const current = tables.daily?.find(
    (row) =>
      row.trade_date === commit.trade_date &&
      row.portfolio_key === portfolioKey,
  );
  const nRows = (role: string) =>
    (tables[role] || []).filter((row) => row.portfolio_key === portfolioKey);
  return (
    <>
      {tab !== "signal" && settings.evaluation_status !== "done" && (
        <div className="online-warning" role="status">
          {t("onlineReport.incomplete")}
          {settings.missing_dates.length > 0 && (
            <span>
              {t("onlineReport.missingDates")}:{" "}
              {settings.missing_dates.join(", ")}
            </span>
          )}
        </div>
      )}
      <PortfolioSelector
        portfolios={keys.map((key) => ({
          portfolio_id: settings.portfolios[key],
        }))}
        value={String(keys.indexOf(portfolioKey))}
        onChange={(value) => onPortfolioChange(keys[Number(value)])}
      />
      {requestedKey && requestedKey !== portfolioKey && (
        <p role="status">{t("portfolio.unavailable")}</p>
      )}
      {tab !== "signal" && (
        <div className="online-report-toolbar">
          <span>{t("onlineReport.simulated")}</span>
          {evaluation.missing_market_as_suspension === true && (
            <span className="online-assumption">
              <Info aria-hidden="true" />
              {t("onlineReport.suspensionAssumption")}
            </span>
          )}
          <small>
            {String(tables.daily?.[0]?.trade_date || commit.trade_date)} →{" "}
            {commit.trade_date}
          </small>
        </div>
      )}
      {tab === "signal" ? (
        <>
          {outcomes.error && (
            <p role="alert" className="online-warning">
              {t("onlineReport.outcomesUnavailable")}: {outcomes.error}{" "}
              <button onClick={() => void outcomes.reload()}>
                {t("retry")}
              </button>
            </p>
          )}
          {!outcomes.data?.diagnostics.some(
            (row) => row.portfolio_key === portfolioKey,
          ) &&
            outcomes.data?.previous && (
              <PredictionOutcomes
                key={`${outcomes.data.previous.commit.commit_id}:${portfolioKey}`}
                evaluation={outcomes.data.previous}
                portfolioKey={portfolioKey}
                cache={cache}
              />
            )}
          <h3 className="prediction-title">
            {t("onlineReport.currentPrediction")} ·{" "}
            {dateInput(commit.trade_date)}
          </h3>
          <PortfolioTargets
            key={portfolioKey}
            rows={tables.signal}
            topN={topN}
            outcomes={{
              labels: outcomes.data?.labels || [],
              diagnostics: outcomes.data?.diagnostics.find(
                (row) => row.portfolio_key === portfolioKey,
              ),
            }}
          />
        </>
      ) : tab === "portfolio" ? (
        <>
          <div className="online-metrics">
            <Kpi
              label={t("onlineReport.netValue")}
              value={display(current?.net_value, "score")}
            />
            <Kpi
              label={t("onlineReport.cashWeight")}
              value={display(current?.cash_weight, "percent")}
            />
            <Kpi
              label={t("onlineReport.positionCount")}
              value={current?.count}
            />
            <Kpi
              label={t("onlineReport.turnover")}
              value={display(current?.turnover, "percent")}
            />
          </div>
          <PortfolioLedger
            key={portfolioKey}
            tables={{
              positions: nRows("positions").map((row) => ({
                ...row,
                name: tables.signal.find(
                  (signal) => signal.ts_code === row.ts_code,
                )?.name,
              })),
              orders: nRows("orders"),
              trades: nRows("trades"),
            }}
            date={commit.trade_date}
          />
        </>
      ) : (
        <Performance
          key={`${commit.commit_id}:${portfolioKey}`}
          rows={nRows("daily")}
          summary={nRows("summary")}
          topN={topN}
          benchmarks={settings.dimensions.benchmarks}
        />
      )}
    </>
  );
}
function Kpi({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{display(value)}</strong>
    </div>
  );
}

export function CommitProvenance({ commit }: { commit: OnlineCommit }) {
  const { t } = useTranslation();
  const settings = commit.protocol.report;
  return (
    <section className="online-provenance">
      <h3>{t("onlineReport.provenance")}</h3>
      <div className="online-model">
        <span>
          <small>{t("onlineReport.commitId")}</small>
          <code>{commit.commit_id}</code>
        </span>
        <span>
          <small>{t("started")}</small>
          <code>{commit.started_at}</code>
        </span>
        {Object.entries(commit.model_identity).map(([key, value]) => (
          <span key={key}>
            <small>{key}</small>
            <code>{value}</code>
          </span>
        ))}
        <span>
          <small>{t("onlineReport.strategyId")}</small>
          <code>{settings.strategy_identity}</code>
        </span>
        <pre>{JSON.stringify(settings.portfolios, null, 2)}</pre>
      </div>
    </section>
  );
}
