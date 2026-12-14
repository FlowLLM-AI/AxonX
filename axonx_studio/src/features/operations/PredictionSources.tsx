import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { previewWorkspaceFile } from "../../shared/api/workspace";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { useRefresh } from "../../shared/hooks/useRefresh";
import { dateInput, formatFixed, formatPercent } from "../../shared/lib/format";
import { RankingFields } from "./RankingFields";
import type { Selection } from "./rollingBooks";
import {
  observationPath,
  parseObservation,
  type Observation,
  type ObservationKey,
} from "./observation";
import { slotLabel } from "./daily";

export function PredictionSources({
  task,
  started,
  day,
  slot,
  model,
  target,
  running,
  selection,
  onChange,
  children,
}: ObservationKey & {
  target?: string;
  running: boolean;
  selection?: Selection;
  onChange: (s: Selection) => void;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith("zh") ? "zh" : "en";
  const load = useCallback(
    async (signal: AbortSignal) => {
      const key = { task, started, day, slot, model };
      const path = observationPath(key);
      if (!path) return null;
      const preview = await previewWorkspaceFile(
        { path, allow_missing: true },
        { target, signal },
      );
      if (!preview) return null;
      const view =
        preview.kind === "json" && !preview.truncated
          ? parseObservation(preview.data, key)
          : null;
      if (!view) throw new Error("Invalid observation");
      return view;
    },
    [task, started, day, slot, model, target],
  );
  const { data, reload, error } = useAsyncResource(load);
  useRefresh(reload, running && !data);
  const [official, setOfficial] = useState(false);
  if (!data)
    return (
      <>
        {error && (
          <p className="online-warning" role="status">
            {t("shadowReport.invalid")}{" "}
            <button type="button" onClick={() => void reload()}>
              {t("retry")}
            </button>
          </p>
        )}
        {children}
      </>
    );
  return (
    <>
      <div
        className="online-sources"
        role="group"
        aria-label={t("shadowReport.source")}
      >
        <button
          type="button"
          aria-pressed={!official}
          onClick={() => setOfficial(false)}
        >
          {data.title[locale]} · {t("shadowReport.shadow")}
        </button>
        <button
          type="button"
          aria-pressed={official}
          onClick={() => setOfficial(true)}
        >
          {t("shadowReport.official")}
        </button>
      </div>
      <div hidden={official}>
        <ShadowRankings
          view={data}
          day={day}
          slot={slot}
          value={selection ?? data.default}
          onChange={onChange}
        />
      </div>
      {official && children}
    </>
  );
}

function ShadowRankings({
  view,
  day,
  slot,
  value,
  onChange,
}: {
  view: Observation;
  day: string;
  slot: string;
  value: Selection;
  onChange: (s: Selection) => void;
}) {
  const { t } = useTranslation();
  const { pool, ema_percent: ema, top_n: top } = value;
  const selected = view.pools.find((p) => p.id === pool);
  const rows = selected?.rankings[ema]?.slice(0, top);
  return (
    <>
      <fieldset className="portfolio-selector">
        <legend>{t("backtest.portfolio")}</legend>
        <div className="portfolio-fields">
          <RankingFields view={view} value={value} onChange={onChange} />
        </div>
        <dl className="portfolio-facts">
          <div>
            <dt>{t("portfolio.fields.trade_time")}</dt>
            <dd>{slotLabel(slot)}</dd>
          </div>
          <div>
            <dt>{t("shadowReport.scored")}</dt>
            <dd>{view.rows}</dd>
          </div>
          <div>
            <dt>{t("shadowReport.eligible")}</dt>
            <dd>{view.eligible}</dd>
          </div>
          <div>
            <dt>{t("shadowReport.todayWeight")}</dt>
            <dd>{100 - ema}%</dd>
          </div>
        </dl>
      </fieldset>
      <h3 className="prediction-title">
        {t("shadowReport.shadow")} · {dateInput(day)} · {slotLabel(slot)}
      </h3>
      <div className="online-table-card">
        <div className="online-table-tools">
          <span>
            {t("shadowReport.hint", {
              previous: dateInput(view.previous),
              slot: slotLabel(slot),
            })}
          </span>
          <span>
            {t("portfolio.slots", { count: rows?.length ?? 0, total: top })}
          </span>
        </div>
        {!rows?.length ? (
          <p className="empty-state">{t("portfolio.empty")}</p>
        ) : (
          <div className="online-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("portfolio.rank")}</th>
                  <th>{t("portfolio.code")}</th>
                  <th>{t("shadowReport.name")}</th>
                  <th>{t("shadowReport.emaScore")}</th>
                  <th>{t("shadowReport.raw")}</th>
                  <th>{t("shadowReport.price")}</th>
                  <th>{t("shadowReport.previous")}</th>
                  <th>{t("shadowReport.change")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([i, value], index) => {
                  const s = view.stocks[i];
                  return (
                    <tr key={s.ts_code}>
                      <td>{index + 1}</td>
                      <td>{s.ts_code}</td>
                      <td>{s.name || "—"}</td>
                      <td>
                        <strong>{formatFixed(value, 6)}</strong>
                      </td>
                      <td>{formatFixed(s.pred, 6)}</td>
                      <td>{formatFixed(s.signal_price)}</td>
                      <td>{formatPercent(s.daily_return)}</td>
                      <td>{formatPercent(s.same_time_return)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
