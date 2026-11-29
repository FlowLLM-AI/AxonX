import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { isArtifactRecord, loadJsonArtifact } from "../../shared/api/artifacts";
import type { ArtifactRecord } from "../../shared/api/contracts";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { selectOptions } from "../../shared/lib/values";
import { Picker } from "../../shared/ui/Select";
import { getTaskStatus } from "../tasks/api";
import { PortfolioSelector } from "../research/PortfolioSelector";
import { valueKey } from "../research/portfolio";
import { ReportTable } from "./ReportTable";
import {
  parsePortfolioComparison,
  TOP_NS,
  topRows,
  type TopStock,
} from "./topComparisonData";

export function TopComparison({
  taskId,
  startedAt,
  artifact,
  target,
  windowKey,
  status,
  reason,
}: {
  taskId: string;
  startedAt: string;
  artifact?: ArtifactRecord;
  target?: string;
  windowKey: string;
  status?: string;
  reason?: string;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState("");
  const [diagnosticN, setDiagnosticN] = useState<number | null>(null);
  const [portfolioKey, setPortfolioKey] = useState("");
  const [scope, setScope] = useState<"buyable" | "all">("buyable");
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!artifact || !taskId || !startedAt) return null;
      if (!isArtifactRecord(artifact))
        throw new Error(t("topComparison.invalid"));
      const verifyTask = async () => {
        const owner = await getTaskStatus(taskId, { target, signal });
        signal.throwIfAborted();
        if (owner.started_at !== startedAt)
          throw new Error(t("onlinePipeline.replacedChild"));
      };
      await verifyTask();
      const artifactData = await loadJsonArtifact(taskId, artifact, {
        target,
        signal,
      });
      await verifyTask();
      const data = parsePortfolioComparison(artifactData);
      if (data.key !== windowKey) throw new Error(t("topComparison.invalid"));
      return data;
    },
    [artifact, taskId, startedAt, target, windowKey, t],
  );
  const { data: report, error, loading, reload } = useAsyncResource(load);
  if (!portfolioKey && report)
    setPortfolioKey(Object.keys(report.portfolios)[0]);
  if (!artifact)
    return <p className="compare-empty">{t("topComparison.unavailable")}</p>;
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => void reload()}>{t("retry")}</button>
      </p>
    );
  if (!report)
    return (
      <p>{loading ? t("shell.loading") : t("topComparison.unavailable")}</p>
    );
  const keys = Object.keys(report.portfolios);
  const selected = keys.includes(portfolioKey) ? portfolioKey : keys[0];
  const identity = report.portfolios[selected];
  const data = Object.values(report.universes).find(
    (snapshot) => valueKey(snapshot.universe) === valueKey(identity.universe),
  )!;
  const n =
    scope === "buyable"
      ? Number(identity.top_n)
      : (diagnosticN ?? Number(identity.top_n));
  const rows = topRows(data, scope, n);
  const limits = [...new Set([...TOP_NS, Number(identity.top_n)])].sort(
    (a, b) => a - b,
  );
  const pair = (a?: number, b?: number, precision = 6) =>
    `${a === undefined ? "—" : a.toFixed(precision)} / ${b === undefined ? "—" : b.toFixed(precision)}`;
  const sides = (r: Record<string, unknown>) =>
    [
      r.online as TopStock | undefined,
      r.offline as TopStock | undefined,
    ] as const;
  const filters = (
    <div className="top-comparison-filters">
      {scope === "all" && (
        <div className="comparison-top-picker">
          <Picker
            label={t("topComparison.topN")}
            value={String(n)}
            onChange={(value) => {
              setDiagnosticN(Number(value));
              setExpanded("");
            }}
            className="online-model-picker"
            options={selectOptions(
              limits.map(String),
              Object.fromEntries(
                limits.map((size) => [String(size), `Top ${size}`]),
              ),
            )}
          />
        </div>
      )}
      <div className="comparison-pool-picker">
        <Picker
          label={t("topComparison.scope")}
          value={scope}
          onChange={(value) => {
            setScope(value as "buyable" | "all");
            setExpanded("");
          }}
          className="online-model-picker"
          options={selectOptions(["buyable", "all"], {
            buyable: t("topComparison.buyable"),
            all: t("topComparison.all"),
          })}
        />
      </div>
      <label className="compare-difference-filter">
        <input
          type="checkbox"
          checked={onlyDifferences}
          onChange={(e) => setOnlyDifferences(e.target.checked)}
        />
        {t("topComparison.onlyDifferences")}
      </label>
    </div>
  );
  const selection =
    data.score_selection.method === "seed"
      ? `seed_${data.score_selection.seeds[0]}`
      : data.score_selection.method;
  return (
    <section className="top-comparison">
      <PortfolioSelector
        portfolios={keys.map((key) => ({
          portfolio_id: report.portfolios[key],
        }))}
        value={String(keys.indexOf(selected))}
        unavailable={!!portfolioKey && portfolioKey !== selected}
        onChange={(value) => {
          setPortfolioKey(keys[Number(value)]);
          setDiagnosticN(null);
          setExpanded("");
        }}
      />
      <div
        className="top-comparison-summary"
        title={`${t("topComparison.order")} · ${t("topComparison.stdHint")} · ${t("topComparison.selection")} ${selection}`}
      >
        {status && (
          <span className={`online-status status-${status}`}>
            {t(`onlinePipeline.status.${status}`, status)}
          </span>
        )}
        <span>{data.key}</span>
        <span>
          {t("topComparison.counts", {
            online: data.scopes[scope].online.count.toLocaleString(),
            offline: data.scopes[scope].offline.count.toLocaleString(),
          })}
        </span>
        <span className="top-overlap">
          {t("topComparison.overlap", {
            count: rows.filter((r) => r.membership === "both").length,
            n,
          })}
        </span>
        {reason && <span>{t(`onlinePipeline.reasons.${reason}`, reason)}</span>}
        <span
          className="top-comparison-info"
          aria-label={`${t("topComparison.order")} · ${t("topComparison.stdHint")}`}
        >
          ⓘ
        </span>
      </div>
      <details className="portfolio-definition">
        <summary>{t("portfolio.consistency")}</summary>
        <ReportTable
          rows={Object.entries(report.stages[selected]).map(
            ([stage, result]) => ({
              stage: t(`nightly.checks.${stage}`, stage),
              result: t(
                `onlinePipeline.status.${result.consistent ? "consistent" : "different"}`,
              ),
              offline_rows: result.offline_rows,
              online_rows: result.online_rows,
            }),
          )}
          columns={[
            { key: "stage", label: t("portfolio.stage") },
            { key: "result", label: t("portfolio.result") },
            { key: "offline_rows", label: t("portfolio.offlineRows") },
            { key: "online_rows", label: t("portfolio.onlineRows") },
          ]}
        />
      </details>
      <ReportTable
        key={`${selected}:${scope}:${n}:${onlyDifferences}`}
        actions={filters}
        rows={onlyDifferences ? rows.filter((r) => r.different) : rows}
        columns={[
          {
            key: "code",
            label: t("topComparison.code"),
            render: (r) => (
              <code className="compare-stock-code">{String(r.code)}</code>
            ),
          },
          {
            key: "name",
            label: t("topComparison.name"),
            render: (r) => (
              <button
                className="compare-stock-button"
                aria-expanded={expanded === r.code}
                onClick={() =>
                  setExpanded(expanded === r.code ? "" : String(r.code))
                }
                title={`${(r.online as TopStock | undefined)?.name || "—"} / ${(r.offline as TopStock | undefined)?.name || "—"}`}
              >
                {String(r.name)}
              </button>
            ),
          },
          {
            key: "membership",
            label: t("topComparison.membership"),
            render: (r) => (
              <span
                className={`online-status status-${r.membership === "both" ? "consistent" : "different"}`}
              >
                {t(`topComparison.${r.membership}`)}
              </span>
            ),
          },
          {
            key: "rank",
            label: t("topComparison.rank"),
            render: (r) => {
              const [a, b] = sides(r);
              return pair(a?.rank ?? undefined, b?.rank ?? undefined, 0);
            },
          },
          {
            key: "score",
            label: t("topComparison.score"),
            render: (r) => {
              const [a, b] = sides(r);
              return pair(a?.score, b?.score);
            },
          },
          {
            key: "delta",
            label: t("topComparison.delta"),
            render: (r) =>
              typeof r.delta === "number" ? r.delta.toExponential(3) : "—",
          },
          {
            key: "std",
            label: t("topComparison.std"),
            render: (r) => {
              const [a, b] = sides(r);
              return pair(a?.std, b?.std);
            },
          },
        ]}
        renderExpanded={(r) => {
          if (expanded !== r.code) return null;
          const [a, b] = sides(r);
          return (
            <div className="top-seeds">
              <p>
                {t("topComparison.names")}: {a?.name || "—"} / {b?.name || "—"}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Seed</th>
                    <th>{t("topComparison.score")}</th>
                    <th>{t("topComparison.delta")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...new Set([
                      ...Object.keys(a?.seeds || {}),
                      ...Object.keys(b?.seeds || {}),
                    ]),
                  ].map((seed) => (
                    <tr key={seed}>
                      <td>{seed}</td>
                      <td>{pair(a?.seeds[seed], b?.seeds[seed])}</td>
                      <td>
                        {a?.seeds[seed] !== undefined &&
                        b?.seeds[seed] !== undefined
                          ? (a.seeds[seed] - b.seeds[seed]).toExponential(3)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      />
    </section>
  );
}
