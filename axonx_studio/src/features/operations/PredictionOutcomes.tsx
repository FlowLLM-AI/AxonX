import { useCallback, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { dateInput } from "../../shared/lib/format";
import {
  PortfolioOutcomeSummary,
  PortfolioTargets,
} from "../research/PortfolioTargets";
import type {
  ArtifactTableCache,
  PredictionOutcomes as Outcomes,
} from "./artifactCache";

export function PredictionOutcomes({
  evaluation,
  portfolioKey,
  cache,
}: {
  evaluation: Outcomes;
  portfolioKey: string;
  cache: ArtifactTableCache;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const { commit, labels, diagnostics } = evaluation;
  const identity = commit.protocol.report.portfolios[portfolioKey];
  const finding = diagnostics.find((row) => row.portfolio_key === portfolioKey);
  const load = useCallback(
    (signal: AbortSignal) =>
      expanded && identity
        ? cache.signals(commit, identity, signal)
        : Promise.resolve(null),
    [cache, commit, expanded, identity],
  );
  const { data, error, loading, reload } = useAsyncResource(load);
  if (!identity || !finding) return null;
  return (
    <section
      className="prediction-outcomes"
      aria-label={t("onlineReport.previousOutcomes")}
    >
      <header>
        <div>
          <h3>{t("onlineReport.previousOutcomes")}</h3>
          <p>
            {dateInput(commit.trade_date)} · {commit.trade_time.slice(0, 2)}:
            {commit.trade_time.slice(2)}
          </p>
        </div>
        <button
          type="button"
          className="secondary-button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          {t(
            expanded
              ? "onlineReport.hidePreviousStocks"
              : "onlineReport.showPreviousStocks",
          )}
        </button>
      </header>
      <PortfolioOutcomeSummary diagnostics={finding} />
      <div id={id} hidden={!expanded}>
        {error ? (
          <p role="alert" className="online-warning">
            {error} <button onClick={() => void reload()}>{t("retry")}</button>
          </p>
        ) : loading ? (
          <p role="status">{t("shell.loading")}</p>
        ) : (
          data && (
            <PortfolioTargets
              rows={data}
              topN={Number(identity.top_n)}
              outcomes={{ labels }}
            />
          )
        )}
      </div>
    </section>
  );
}
