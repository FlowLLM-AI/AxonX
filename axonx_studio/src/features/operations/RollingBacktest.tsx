import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { useChart, type ChartRenderer } from "../../shared/hooks/useChart";
import { dateInput, formatPercent, formatFixed } from "../../shared/lib/format";
import { Picker } from "../../shared/ui/Select";
import { useRollingTable } from "./useRollingIndex";
import { RankingFields } from "./RankingFields";
import { slotLabel } from "./daily";
import {
  bookCurves,
  type BookIndex,
  type Summary,
  type Selection,
  type Curve,
} from "./rollingBooks";

function BookChart({
  dates,
  curve,
  summary,
}: {
  dates: string[];
  curve: Curve;
  summary: Summary;
}) {
  const { t } = useTranslation();
  const render = useCallback<ChartRenderer>(
    (chart, token) => {
      const ink = token("--ink"),
        muted = token("--muted"),
        line = token("--line");
      const peak = dates.indexOf(summary.peak || ""),
        trough = dates.indexOf(summary.trough || "");
      const pct = (n: number) => (100 * n).toFixed(2) + "%";
      const segment = curve.net.map((x, i) =>
        i >= peak && i <= trough ? x : null,
      );
      chart.setOption(
        {
          animation: false,
          grid: { left: 76, right: 36, top: 54, bottom: 74 },
          tooltip: {
            trigger: "axis",
            renderMode: "richText",
            confine: true,
            valueFormatter: pct,
          },
          legend: {
            top: 6,
            textStyle: { color: ink },
            data: [t("rolling.net"), t("rolling.gross")],
          },
          xAxis: {
            type: "category",
            data: dates.map(dateInput),
            boundaryGap: false,
            axisLabel: { color: muted, hideOverlap: true },
            axisLine: { lineStyle: { color: line } },
          },
          yAxis: {
            type: "value",
            axisLabel: {
              color: muted,
              formatter: (v: number) => Math.round(100 * v) + "%",
            },
            splitLine: { lineStyle: { color: line } },
          },
          dataZoom: [
            { type: "inside", zoomOnMouseWheel: "ctrl" },
            {
              type: "slider",
              bottom: 8,
              height: 22,
              textStyle: { color: muted },
            },
          ],
          series: [
            {
              type: "line",
              name: t("rolling.net"),
              color: token("--accent"),
              data: curve.net,
              showSymbol: false,
              lineStyle: { width: 2.5 },
            },
            {
              type: "line",
              name: t("rolling.gross"),
              color: token("--accent-2"),
              data: curve.gross,
              showSymbol: false,
              lineStyle: { width: 1.8, type: "dashed" },
            },
            {
              type: "line",
              data: segment,
              silent: true,
              color: token("--danger"),
              tooltip: { show: false },
              showSymbol: false,
              lineStyle: { width: 3 },
            },
            {
              type: "line",
              silent: true,
              tooltip: { show: false },
              data: curve.net.map((v, i) => (i === trough ? v : null)),
              showAllSymbol: true,
              color: token("--danger"),
              symbol: "circle",
              symbolSize: 9,
              label: {
                show: true,
                position: trough > dates.length * 0.82 ? "left" : "right",
                formatter: pct(summary.drawdown),
                color: ink,
                fontWeight: 600,
                backgroundColor: token("--surface"),
                padding: 4,
              },
            },
          ],
        },
        true,
      );
    },
    [dates, curve, summary, t],
  );
  const host = useChart(render);
  return <div className="rolling-chart" ref={host} />;
}

interface RollingProps {
  index: BookIndex;
  target?: string;
  selection?: Selection;
  onChange: (s: Selection) => void;
  refresh: () => void;
}
export function RollingBacktest({
  initialSlot,
  ...props
}: RollingProps & { initialSlot?: string }) {
  const [choice, setChoice] = useState("");
  const { index, selection, target } = props;
  const slot = index.slots.includes(choice)
    ? choice
    : initialSlot && index.slots.includes(initialSlot)
      ? initialSlot
      : index.slots[0];
  const table = useRollingTable(index, selection, target);
  return (
    <RollingReport {...props} slot={slot} onSlot={setChoice} table={table} />
  );
}

export function RollingReport({
  index,
  target,
  slot,
  onSlot,
  selection,
  onChange,
  refresh,
  table,
}: RollingProps & {
  slot: string;
  onSlot: (slot: string) => void;
  table: ReturnType<typeof useRollingTable>;
}) {
  const { t } = useTranslation();
  const filter = selection ?? index.default;
  const { pool, ema_percent: ema, top_n: top } = filter;
  const curves = useAsyncResource(
    useCallback(
      (signal: AbortSignal) =>
        bookCurves(index, pool, ema, slot, { signal, target }),
      [index, pool, ema, slot, target],
    ),
  );
  const rows = table.data?.filter((r) => r.top === top) ?? [];
  const summary = rows.find((r) => r.slot === slot);
  const curve = curves.data?.[top];
  const showDate = (v: string | null) => (v ? dateInput(v) : "—");
  const fields = [
    "net",
    "annual",
    "drawdown",
    "gross_add",
    "turnover",
    "top_rankic",
  ] as const;
  const format = (r: Summary, k: (typeof fields)[number]) =>
    k === "top_rankic" ? formatFixed(r[k], 4) : formatPercent(r[k]);
  return (
    <div className="rolling-books">
      <div className="rolling-heading">
        <strong>
          {t("rolling.latest")} · {dateInput(index.start)} —{" "}
          {dateInput(index.end)}
        </strong>
        <span>
          {t("rolling.coverage", {
            days: index.dates.length,
            slots: index.slots.length,
            count: index.count,
          })}
        </span>
        <button className="secondary-button" onClick={refresh}>
          {t("onlinePipeline.refresh")}
        </button>
      </div>
      <fieldset className="portfolio-selector">
        <legend>{t("backtest.portfolio")}</legend>
        <div className="portfolio-fields">
          <label>
            <Picker
              value={slot}
              label={t("portfolio.fields.trade_time")}
              onChange={onSlot}
              options={index.slots.map((x) => ({
                label: slotLabel(x),
                value: x,
              }))}
            />
          </label>
          <RankingFields view={index} value={filter} onChange={onChange} />
        </div>
      </fieldset>
      {table.error || curves.error ? (
        <p role="alert" className="online-warning">
          {t("rolling.unavailable")}{" "}
          <button
            type="button"
            onClick={() => {
              refresh();
              void table.reload();
              void curves.reload();
            }}
          >
            {t("retry")}
          </button>
        </p>
      ) : !summary || !curve ? (
        <p className="loading-state">{t("shell.loading")}</p>
      ) : (
        <>
          <div className="rolling-metrics">
            {fields.map((k) => (
              <div key={k}>
                <span>{t(`rolling.${k}`)}</span>
                <strong>{format(summary, k)}</strong>
              </div>
            ))}
          </div>
          <div className="online-table-card">
            <div className="online-table-tools">
              <strong>
                {slotLabel(slot)} · Top {top} · EMA {(ema / 100).toFixed(2)}
              </strong>
              <span>
                {t("rolling.drawdown")} · {showDate(summary.peak)} →{" "}
                {showDate(summary.trough)} · {t("rolling.recovered")}{" "}
                {showDate(summary.recovered)}
              </span>
            </div>
            <BookChart dates={index.dates} curve={curve} summary={summary} />
          </div>
          <p className="rolling-help">{t("rolling.cost")}</p>
          <h3 className="prediction-title">{t("rolling.compare")}</h3>
          <div className="online-table-card">
            <div className="online-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("portfolio.fields.trade_time")}</th>
                    {fields.map((k) => (
                      <th key={k}>{t(`rolling.${k}`)}</th>
                    ))}
                    <th>{t("rolling.trough")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.slot} aria-selected={row.slot === slot}>
                      <td>
                        <button
                          type="button"
                          className="compare-text-action"
                          onClick={() => onSlot(row.slot)}
                        >
                          {slotLabel(row.slot)}
                        </button>
                      </td>
                      {fields.map((k) => (
                        <td key={k}>{format(row, k)}</td>
                      ))}
                      <td>{showDate(row.trough)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <details className="rolling-help">
        <summary>{t("rolling.groups")}</summary>
        {index.groups.map((g) => (
          <p key={g.group}>
            {g.use_to === null ? t("rolling.newest") : g.group} ·{" "}
            {dateInput(String(g.use_from))} {t("rolling.from")} ·{" "}
            {t("portfolio.seedCount", { count: g.seeds })}{" "}
            {String(g.use_from) > index.end ? t("rolling.pending") : ""}
          </p>
        ))}
      </details>
    </div>
  );
}
