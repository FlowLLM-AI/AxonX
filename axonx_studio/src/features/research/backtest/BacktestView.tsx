import { AlertTriangle, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BacktestPortfolioReport } from "../../../shared/api/contracts";
import { taskDirectory } from "../../../shared/lib/tasks";
import { PortfolioSelector } from "../PortfolioSelector";
import { PortfolioTargets } from "../PortfolioTargets";
import { PortfolioLedger } from "../PortfolioLedger";
import { usePortfolioSelection, valueKey } from "../portfolio";
import { useAsyncResource } from "../../../shared/hooks/useAsyncResource";
import { loadBacktest, loadBacktestLedger, loadBacktestTargets } from "./api";
import { Overview } from "./BacktestOverview";
import { SummaryView } from "./BacktestSummary";
import type { BacktestArtifact, DailyRow, SummaryRow } from "./types";

export function BacktestView({
  meta,
  target,
}: {
  meta: BacktestArtifact;
  target?: string;
}) {
  return (
    <PortfolioBacktest
      key={`${target || ""}:${taskDirectory(meta.task_id)}:${meta.started_at}`}
      meta={meta}
      target={target}
    />
  );
}

function PortfolioBacktest({
  meta,
  target,
}: {
  meta: BacktestArtifact;
  target?: string;
}) {
  const { t } = useTranslation();
  const [universe, setUniverse, unavailable] = usePortfolioSelection(
    meta.output_params.portfolios,
  );
  const cache = useRef(
    new Map<string, { daily: DailyRow[]; summary: SummaryRow[] }>(),
  );
  const report = meta.output_params.portfolios[Number(universe)];
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setDaily([]);
    setSummary([]);
    const cacheKey = valueKey(report);
    const cached = cache.current.get(cacheKey);
    if (cached) {
      setDaily(cached.daily);
      setSummary(cached.summary);
      setLoading(false);
      return () => controller.abort();
    }
    loadBacktest(meta, universe, { target, signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        cache.current.set(cacheKey, data);
        setDaily(data.daily);
        setSummary(data.summary);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [meta, target, universe, report]);

  return (
    <section>
      <PortfolioSelector
        portfolios={meta.output_params.portfolios}
        value={universe}
        onChange={setUniverse}
        unavailable={unavailable}
      />
      {report && (
        <div className="backtest-report-dates">
          {report.date_range.start} – {report.date_range.end} · {report.days}{" "}
          {t("backtest.days")}
        </div>
      )}
      {loading ? (
        <div className="research-loading">
          <LoaderCircle className="spin" />
        </div>
      ) : error || !report || !daily.length ? (
        <div className="data-gap">
          <AlertTriangle />
          <strong>{t("backtest.unable_to_load_backtest_artifacts")}</strong>
          <span>{error || t("backtest.daily_parquet_is_empty")}</span>
        </div>
      ) : (
        <BacktestReport
          key={universe}
          meta={report}
          daily={daily}
          summary={summary}
          source={meta}
          portfolio={universe}
          target={target}
        />
      )}
    </section>
  );
}

function BacktestReport({
  meta,
  daily,
  summary,
  source,
  portfolio,
  target,
}: {
  meta: BacktestPortfolioReport;
  daily: DailyRow[];
  summary: SummaryRow[];
  source: BacktestArtifact;
  portfolio: string;
  target?: string;
}) {
  const { t } = useTranslation();
  const topNs = meta.dimensions.top_ns;
  const benchmarks = meta.dimensions.benchmarks;
  const [tab, setTab] = useState<
    | "gross"
    | "net"
    | "quality"
    | "overall"
    | "year"
    | "quarter"
    | "month"
    | "targets"
    | "ledger"
  >("gross");
  const [range, setRange] = useState<[number, number]>([0, daily.length - 1]);
  const [hoveredDate, setHoveredDate] = useState("");
  const [lockedDate, setLockedDate] = useState("");
  const tabs = [
    ...(typeof source.output_params.protocol.portfolio_task_id === "string"
      ? [["targets", t("portfolio.targets")]]
      : []),
    ...(meta.artifacts.positions ? [["ledger", t("portfolio.ledger")]] : []),
    ["gross", t("backtest.gross_return")],
    ["net", t("backtest.net_return")],
    ["quality", t("backtest.model_quality")],
    ["overall", t("backtest.overall")],
    ["year", t("backtest.yearly")],
    ["quarter", t("backtest.quarterly")],
    ["month", t("backtest.monthly")],
  ];
  return (
    <div className="backtest-report">
      {meta.evaluation_status === "incomplete_market_data" && (
        <div className="data-gap" role="alert">
          <AlertTriangle />
          <span>{t("backtest.incomplete_market_data")}</span>
        </div>
      )}
      <nav className="backtest-tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key as typeof tab)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "targets" || tab === "ledger" ? (
        <ExecutionDetails
          meta={source}
          portfolio={portfolio}
          target={target}
          view={tab}
          date={lockedDate || hoveredDate || daily.at(-1)!.trade_date}
        />
      ) : tab === "gross" || tab === "net" || tab === "quality" ? (
        <Overview
          view={tab}
          daily={daily}
          topNs={topNs}
          benchmarks={benchmarks}
          range={range}
          setRange={setRange}
          hoveredDate={hoveredDate}
          setHoveredDate={setHoveredDate}
          lockedDate={lockedDate}
          setLockedDate={setLockedDate}
        />
      ) : (
        <SummaryView
          rows={summary.filter((row) => row.period_type === tab)}
          topNs={topNs}
          benchmarks={benchmarks}
        />
      )}
    </div>
  );
}

function ExecutionDetails({
  meta,
  portfolio,
  target,
  view,
  date,
}: {
  meta: BacktestArtifact;
  portfolio: string;
  target?: string;
  view: "targets" | "ledger";
  date: string;
}) {
  const { t } = useTranslation();
  const [selectedDate, setSelectedDate] = useState(date);
  const load = useCallback(
    (signal: AbortSignal) =>
      view === "targets"
        ? loadBacktestTargets(meta, portfolio, { target, signal }).then(
            (rows) => ({ signals: rows as Record<string, unknown>[] }),
          )
        : loadBacktestLedger(meta, portfolio, { target, signal }),
    [meta, portfolio, target, view],
  );
  const { data, loading, error } = useAsyncResource(load);
  const rows: Record<string, Record<string, unknown>[]> = data || {};
  const report = meta.output_params.portfolios[Number(portfolio)];
  return (
    <section>
      <label>
        {t("portfolio.date")}{" "}
        <input
          type="date"
          value={`${selectedDate.slice(0, 4)}-${selectedDate.slice(4, 6)}-${selectedDate.slice(6)}`}
          min={`${report.date_range.start.slice(0, 4)}-${report.date_range.start.slice(4, 6)}-${report.date_range.start.slice(6)}`}
          max={`${report.date_range.end.slice(0, 4)}-${report.date_range.end.slice(4, 6)}-${report.date_range.end.slice(6)}`}
          onChange={(event) =>
            event.target.value &&
            setSelectedDate(event.target.value.replaceAll("-", ""))
          }
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : loading ? (
        <p>{t("shell.loading")}</p>
      ) : view === "targets" ? (
        <PortfolioTargets
          rows={(rows.signals || []).filter(
            (row) => row.trade_date === selectedDate,
          )}
          topN={Number(report.portfolio_id.top_n)}
        />
      ) : (
        <PortfolioLedger tables={rows} date={selectedDate} />
      )}
    </section>
  );
}
