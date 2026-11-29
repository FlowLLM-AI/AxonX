import { useTranslation } from "react-i18next";
import { useState } from "react";
import { ReportTable } from "../operations/ReportTable";
import { dateInput, formatTableValue } from "../../shared/lib/format";
import { signalKey } from "./portfolio";

export function PortfolioOutcomeSummary({
  diagnostics,
}: {
  diagnostics: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const mean = diagnostics.top_n_return,
    pool = diagnostics.pool_return;
  const excess =
    typeof mean === "number" && typeof pool === "number" ? mean - pool : null;
  const values = {
    top_n_return: mean,
    pool_return: pool,
    excess_return: excess,
  };
  const partial =
    Number(diagnostics.valid_count) < Number(diagnostics.selected_count) ||
    Number(diagnostics.pool_valid_count) < Number(diagnostics.pool_count);
  return (
    <>
      <dl className="portfolio-outcomes">
        {Object.entries(values).map(([key, value]) => (
          <div key={key}>
            <dt>{t(`onlineReport.outcomes.${key}`)}</dt>
            <dd>{formatTableValue(value, "percent")}</dd>
          </div>
        ))}
      </dl>
      <div className="portfolio-outcome-meta">
        <span>
          {t("onlineReport.settledOn")}:{" "}
          {diagnostics.label_target_date
            ? dateInput(String(diagnostics.label_target_date))
            : "—"}
        </span>
        <span>
          {t("onlineReport.validLabels")}:{" "}
          {formatTableValue(diagnostics.valid_count)} /{" "}
          {formatTableValue(diagnostics.selected_count)}
        </span>
        <span>
          {t("onlineReport.validPoolLabels")}:{" "}
          {formatTableValue(diagnostics.pool_valid_count)} /{" "}
          {formatTableValue(diagnostics.pool_count)}
        </span>
        {["ic", "rank_ic", "ndcg"].map((key) => (
          <span key={key}>
            {t(`onlineReport.outcomes.${key}`)}:{" "}
            {formatTableValue(diagnostics[key], "score")}
          </span>
        ))}
      </div>
      {partial && (
        <p className="online-warning" role="status">
          {t("onlineReport.partialOutcomes")}
        </p>
      )}
    </>
  );
}

export function PortfolioTargets({
  rows,
  topN,
  outcomes,
}: {
  rows: Record<string, unknown>[];
  topN: number;
  outcomes?: {
    labels: Record<string, unknown>[];
    diagnostics?: Record<string, unknown>;
  };
}) {
  const { t } = useTranslation();
  const [showCandidates, setShowCandidates] = useState(false);
  const labels = new Map(outcomes?.labels.map((row) => [signalKey(row), row]));
  const candidates = rows
    .filter(
      (row) =>
        row.is_portfolio_candidate === true &&
        typeof row.target_rank === "number" &&
        row.target_rank > 0,
    )
    .sort((a, b) => Number(a.target_rank) - Number(b.target_rank))
    .map((row) => {
      const label = labels.get(signalKey(row));
      return {
        ...label,
        ...row,
        is_target: Number(row.target_rank) <= topN,
        target_weight: Number(row.target_rank) <= topN ? 1 / topN : null,
        outcome_status: t(
          `onlineReport.labelStatuses.${label?.label_status || "pending"}`,
        ),
      };
    });
  const targets = candidates.filter((row) => row.is_target);
  return (
    <section className="portfolio-targets">
      <div className="portfolio-target-summary">
        <span>
          {t("portfolio.slots", { count: targets.length, total: topN })}
        </span>
        <span>
          {t("portfolio.unallocated", {
            percent: (((topN - targets.length) / topN) * 100).toFixed(2),
          })}
        </span>
      </div>
      {outcomes && (
        <>
          <p className="online-caption">{t("onlineReport.outcomeHint")}</p>
          {outcomes.diagnostics && (
            <PortfolioOutcomeSummary diagnostics={outcomes.diagnostics} />
          )}
        </>
      )}
      <ReportTable
        rows={showCandidates ? candidates : targets}
        defaultSort="target_rank"
        actions={
          <label className="online-checkbox">
            <input
              type="checkbox"
              checked={showCandidates}
              onChange={(event) => setShowCandidates(event.target.checked)}
            />
            {t("portfolio.showCandidates")}
          </label>
        }
        columns={[
          { key: "target_rank", label: t("portfolio.rank"), format: "integer" },
          { key: "ts_code", label: t("portfolio.code") },
          { key: "name", label: t("onlineReport.columns.name") },
          { key: "pred", label: t("portfolio.score"), format: "score" },
          ...(showCandidates
            ? [
                {
                  key: "is_target",
                  label: t("portfolio.isTarget"),
                  format: "boolean" as const,
                },
              ]
            : []),
          {
            key: "target_weight",
            label: t("portfolio.weight"),
            format: "percent",
          },
          ...(outcomes
            ? [
                {
                  key: "label_return",
                  label: t("onlineReport.nextReturn"),
                  format: "percent" as const,
                },
                {
                  key: "outcome_status",
                  label: t("onlineReport.outcomeStatus"),
                },
              ]
            : []),
        ]}
      />
      {!targets.length && <p>{t("portfolio.empty")}</p>}
    </section>
  );
}
