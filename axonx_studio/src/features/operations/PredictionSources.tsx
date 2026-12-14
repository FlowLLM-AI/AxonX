import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { previewWorkspaceFile } from "../../shared/api/workspace";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { useRefresh } from "../../shared/hooks/useRefresh";
import { dateInput, formatFixed, formatPercent } from "../../shared/lib/format";
import { Picker } from "../../shared/ui/Select";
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
  children,
}: ObservationKey & {
  target?: string;
  running: boolean;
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
        <ShadowRankings view={data} day={day} slot={slot} />
      </div>
      {official && children}
    </>
  );
}

function ShadowRankings({
  view,
  day,
  slot,
}: {
  view: Observation;
  day: string;
  slot: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith("zh") ? "zh" : "en";
  const [pool, setPool] = useState(view.default.pool);
  const [ema, setEma] = useState(view.default.ema_percent);
  const [top, setTop] = useState(view.default.top_n);
  const selected = view.pools.find((p) => p.id === pool);
  const rows = selected?.rankings[ema]?.slice(0, top);
  return (
    <>
      <fieldset className="portfolio-selector">
        <legend>{t("backtest.portfolio")}</legend>
        <div className="portfolio-fields">
          <label>
            <Picker
              label={t("portfolio.fields.universe")}
              value={pool}
              onChange={setPool}
              options={view.pools.map((p) => ({
                value: p.id,
                label: p[locale],
              }))}
            />
          </label>
          <label>
            <Picker
              label={t("shadowReport.ema")}
              value={String(ema)}
              onChange={(v) => setEma(Number(v))}
              options={view.ema_percent.map((n) => ({
                value: String(n),
                label: (n / 100).toFixed(2),
              }))}
            />
          </label>
          <label>
            <Picker
              label={t("portfolio.fields.top_n")}
              value={String(top)}
              onChange={(v) => setTop(Number(v))}
              options={view.top_ns.map((n) => ({
                value: String(n),
                label: `Top ${n}`,
              }))}
            />
          </label>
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
