import { useEffect, useRef, useState, type ReactNode } from "react";
import { detail, type History, type Signal, type Rank } from "./api";
import { choiceFor, strategyLabels, type Query, type Entry } from "./selection";
import { clock, dayText, type Translate } from "./format";

type Props = {
  entry: Entry;
  q: Query;
  entries: Entry[];
  t: Translate;
  select: (strategy: string) => void;
};
type Series = { entry: Entry; history: History };
const colors = ["var(--glow)", "var(--blue)", "var(--gold)", "var(--base)"];
const fmt = (n?: number | null, digits = 4) => (n == null || !Number.isFinite(n) ? "—" : n.toFixed(digits));
const pct = (n?: number | null) => (n == null ? "—" : (n > 0 ? "+" : "") + (100 * n).toFixed(2) + "%");
const time = (s: string) => new Date(s).toLocaleTimeString("en-GB", { timeZone: "Asia/Shanghai" });

function Summary({
  title,
  info,
  status,
  stats,
  t,
}: {
  title: string;
  info: string;
  status: string;
  stats: [string, ReactNode][];
  t: Translate;
}) {
  return (
    <aside className="panel summary">
      <div>
        <div className="spread">
          <span className="tiny">{t("当前方案", "STRATEGY")}</span>
          <span className="flex status">{status}</span>
        </div>
        <div className="model">{title}</div>
        <div className="meta">{info}</div>
      </div>
      <svg className="mesh" aria-hidden="true" viewBox="0 0 400 200" preserveAspectRatio="none">
        <defs>
          <linearGradient id="thread">
            <stop stopColor="#43cba4" />
            <stop offset=".5" stopColor="#98fcd6" />
            <stop offset="1" stopColor="#52d7ae" />
          </linearGradient>
        </defs>
        {Array.from({ length: 27 }, (_, i) => (
          <path
            key={i}
            d={`M-10 ${70 + i * 3.3} C100 ${-32 + i * 6.3} 174 ${294 - i * 1.8} 293 ${83 + i * 2.1} S394 ${12 + i * 3.6} 418 ${12 + i * 3.6}`}
            fill="none"
            stroke="url(#thread)"
            strokeWidth=".85"
            opacity={0.85 - i * 0.016}
          />
        ))}
      </svg>
      <div className="stats">
        {stats.map(([k, v]) => (
          <div className="spread stat" key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
    </aside>
  );
}

function Table({
  title,
  tools,
  heads,
  rows,
  t,
}: {
  title: string;
  tools?: ReactNode;
  heads: string[];
  rows: ReactNode[][];
  t: Translate;
}) {
  return (
    <section className="panel detail">
      <div className="spread section">
        <h2>{title}</h2>
        {tools}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r, i) => (
                <tr className="row" key={i}>
                  {r.map((cell, j) => (
                    <td key={j}>{cell ?? "—"}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr className="empty">
                <td colSpan={heads.length}>{t("暂无记录", "No matching records")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Switch({
  labels,
  current,
  onChange,
}: {
  labels: string[];
  current: number;
  onChange: (i: number) => void;
}) {
  return (
    <div className="switch">
      {labels.map((s, i) => (
        <button key={s} aria-pressed={i === current} onClick={() => onChange(i)}>
          {s}
        </button>
      ))}
    </div>
  );
}

function Chart({
  lines,
  dates,
  select,
  t,
}: {
  lines: { name: string; id: string; values: number[] }[];
  dates: string[];
  select: Props["select"];
  t: Translate;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(756);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => resize(Math.max(240, Math.round(e.contentRect.width))));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  const [hover, setHover] = useState<number>();
  const at = hover === undefined ? undefined : Math.min(dates.length - 1, hover);
  const values = lines.flatMap((r) => r.values),
    min = Math.min(0, ...values),
    max = Math.max(0, ...values),
    pad = (max - min || 0.01) * 0.12;
  const lo = min - pad,
    hi = max + pad;
  const plotWidth = width - 76;
  const decimals = hi - lo < 0.001 ? 3 : hi - lo < 0.01 ? 2 : 1;
  const x = (i: number) => 62 + (plotWidth * i) / Math.max(1, dates.length - 1),
    y = (v: number) => 9 + (176 * (hi - v)) / (hi - lo);
  return (
    <>
      <div
        ref={host}
        className="plot"
        tabIndex={0}
        aria-label={t("净值曲线，使用左右键查看", "Equity curve, use arrow keys")}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            setHover(
              Math.max(
                0,
                Math.min(dates.length - 1, (at ?? dates.length - 1) + (e.key === "ArrowRight" ? 1 : -1)),
              ),
            );
          }
        }}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          setHover(
            Math.round(
              Math.min(1, Math.max(0, (((e.clientX - b.left) / b.width) * width - 62) / plotWidth)) *
                (dates.length - 1),
            ),
          );
        }}
        onBlur={() => setHover(undefined)}
        onPointerLeave={() => setHover(undefined)}
      >
        <svg viewBox={"0 0 " + width + " 220"} preserveAspectRatio="none">
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--glow)" stopOpacity=".2" />
              <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const v = lo + ((hi - lo) * i) / 4;
            return (
              <g key={i}>
                <path stroke="var(--line)" strokeDasharray="4 4" d={"M62 " + y(v) + " h" + plotWidth} />
                <text x={52} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--muted)">
                  {(v * 100).toFixed(decimals)}%
                </text>
              </g>
            );
          })}
          {Array.from(new Set([0, Math.floor(dates.length / 2), dates.length - 1])).map((i) => (
            <text
              key={i}
              x={x(i)}
              y={213}
              fontSize={12}
              textAnchor={!i ? "start" : i === dates.length - 1 ? "end" : "middle"}
              fill="var(--muted)"
            >
              {dayText(dates[i])}
            </text>
          ))}
          {lines.map((line, j) => {
            const d = "M" + line.values.map((v, i) => x(i) + "," + y(v)).join(" L");
            return (
              <g key={line.id}>
                {j === 0 && dates.length > 1 && (
                  <path d={d + " L" + (width - 14) + " 185 L62 185 Z"} fill="url(#area)" />
                )}
                {dates.length === 1 && <circle r={4} cx={x(0)} cy={y(line.values[0])} fill={colors[j % 4]} />}
                <path
                  d={d}
                  stroke={colors[j % 4]}
                  fill="none"
                  strokeWidth={j ? 1.8 : 2.8}
                  strokeLinejoin="round"
                />
                {at !== undefined && <circle r={4} fill={colors[j % 4]} cx={x(at)} cy={y(line.values[at])} />}
              </g>
            );
          })}
          {at !== undefined && (
            <path d={"M" + x(at) + " 9 v176"} stroke="var(--muted)" strokeDasharray="3 4" />
          )}
        </svg>
        {at !== undefined && (
          <div className="tip" style={at < dates.length / 2 ? { right: "3%" } : { left: "8%" }}>
            {dayText(dates[at])}
            {lines.map((l) => (
              <div key={l.id} className="spread">
                <span>{l.name}</span>
                <b>{pct(l.values[at])}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="keys">
        {lines.map((l, i) => (
          <button
            className={"key " + (!i ? "current" : "")}
            style={{ "--c": colors[i % 4] } as React.CSSProperties}
            key={l.id}
            onClick={() => select(l.id)}
          >
            {l.name}
          </button>
        ))}
      </div>
    </>
  );
}

function historyStats(values: number[]) {
  let peak = 1,
    dd = 0;
  for (const r of values) {
    peak = Math.max(peak, 1 + r);
    dd = Math.min(dd, (1 + r) / peak - 1);
  }
  return { gain: values.at(-1), dd };
}

function Research({
  series,
  props,
  setDay,
  period,
  setPeriod,
}: {
  series: Series[];
  props: Props;
  setDay: (day: string) => void;
  period: number;
  setPeriod: (n: number) => void;
}) {
  const { q, t, select, entry } = props;
  const [tab, choose] = useState(0);
  const h = series[0].history;
  const days = h.daily.slice(-([0, 20, 60, 120][period] || h.daily.length));
  const dates = days.map((d) => d.trade_date);
  const names = strategyLabels(props.entries);
  const lines = series
    .map(({ entry, history }) => {
      const start = history.daily.findIndex((d) => d.trade_date === dates[0]);
      const values = history.daily.slice(start, start + days.length);
      if (start < 0 || values.length !== days.length || !values.every((d, i) => d.trade_date === dates[i]))
        return null;
      const base = start ? history.daily[start - 1].net_value : 1;
      return {
        id: entry.strategy,
        name: names.get(entry.strategy) ?? entry.strategy,
        values: values.map((d) => d.net_value / base - 1),
      };
    })
    .filter((l) => l !== null);
  const stats = historyStats(lines[0].values);
  const chooseDate = (
    <select
      className="link"
      aria-label={t("查看日期", "Inspect date")}
      value={h.day}
      onChange={(e) => setDay(e.target.value)}
    >
      {h.daily
        .slice()
        .reverse()
        .map((d) => (
          <option key={d.trade_date} value={d.trade_date}>
            {dayText(d.trade_date)}
          </option>
        ))}
    </select>
  );
  return (
    <>
      <div className="grid">
        <section className="panel primary">
          <div className="spread">
            <h2>{t("累计收益", "Cumulative return")}</h2>
            <Switch labels={[t("全部", "All"), "20D", "60D", "120D"]} current={period} onChange={setPeriod} />
          </div>
          <div className="flex hero">
            <span className="number">{pct(stats.gain)}</span>
            <span className="meta">
              {dayText(dates[0])} — {dayText(dates.at(-1)!)}
            </span>
          </div>
          <Chart {...{ lines, dates, select, t }} />
        </section>
        <Summary
          title={entry.strategy_label || q.strategy}
          status={t("研究完成", "Complete")}
          info={
            q.batch +
            " · " +
            clock(q.slot) +
            (entry.filters.some((f) => f.key === "top") ? " · Top " + q.top : "")
          }
          t={t}
          stats={[
            [t("期末净值", "Net value"), fmt(days.at(-1)?.net_value)],
            [t("最大回撤", "Max drawdown"), pct(stats.dd)],
            [t("交易日", "Sessions"), days.length],
            [t("期末持仓", "Positions"), days.at(-1)?.count],
          ]}
        />
      </div>
      {lines.length > 1 && (
        <Table
          title={t("同条件方案对比", "Comparable models")}
          t={t}
          heads={[t("方案", "Model"), t("区间收益", "Return"), t("最大回撤", "Drawdown")]}
          rows={lines.map((l) => {
            const s = historyStats(l.values);
            return [<button onClick={() => select(l.id)}>{l.name}</button>, pct(s.gain), pct(s.dd)];
          })}
        />
      )}
      <Table
        title={t("账户明细", "Account details")}
        t={t}
        tools={
          <div className="flex" style={{ gap: 12 }}>
            {chooseDate}
            <Switch current={tab} onChange={choose} labels={[t("持仓", "Positions"), t("订单", "Orders")]} />
          </div>
        }
        heads={
          tab
            ? [t("代码", "Ticker"), t("方向", "Side"), t("金额", "Amount"), t("费用", "Fee")]
            : [t("代码", "Ticker"), t("份额", "Units"), t("市值", "Value")]
        }
        rows={
          tab
            ? h.orders.map((o) => [o.ts_code, o.side, fmt(o.notional ?? o.amount), fmt(o.fee, 6)])
            : h.positions.map((p) => [p.ts_code, fmt(p.units ?? p.shares), fmt(p.market_value ?? p.value)])
        }
      />
    </>
  );
}

function Signals({
  data,
  props,
  filter,
  setFilter,
}: {
  data: Signal;
  props: Props;
  filter: number;
  setFilter: (n: number) => void;
}) {
  const { q, t, entry } = props,
    { rows, summary } = data;
  const compare = q.view === "comparison";
  const inside = (r?: number | null) => r != null && r <= q.top;
  const first = rows.filter((r) => inside(r.rank));
  const direction = (r: Rank) =>
    compare
      ? !inside(r.rank)
        ? 1
        : !inside(r.rank_confirmed)
          ? 2
          : r.rank !== r.rank_confirmed
            ? 3
            : 4
      : r.previous_rank == null
        ? 4
        : r.previous_rank > r.rank!
          ? 1
          : r.previous_rank < r.rank!
            ? 2
            : 3;
  const labels = compare
    ? [t("全部", "All"), t("调入", "In"), t("调出", "Out"), t("调序", "Moved"), t("不变", "Same")]
    : [t("全部", "All"), t("上升", "Up"), t("下降", "Down"), t("不变", "Same"), t("无昨排", "Unranked")];
  const count = (i: number) => rows.filter((r) => direction(r) === i).length;
  const max = Math.max(
    0.000001,
    ...rows.flatMap((r) => [Math.abs(r.score ?? 0), Math.abs(r.score_confirmed ?? 0)]),
  );
  const priceDelta = (r: Rank) =>
    r.signal_price != null && r.signal_price_confirmed != null
      ? fmt(r.signal_price_confirmed - r.signal_price, 2)
      : "—";
  return (
    <>
      <div className="grid">
        <section className="panel primary">
          <div className="spread">
            <h2>{compare ? t("排名变化", "Rank changes") : t("当日排名", "Ranked signals")}</h2>
            <span className="mark">
              {dayText(q.day)} · {clock(q.slot)}
            </span>
          </div>
          <div className="flex hero">
            <span className="number">
              {compare
                ? count(1) + " " + t("进", "in") + " · " + count(2) + " " + t("出", "out")
                : first.length + " / " + q.top}
            </span>
            <span className="meta">
              {compare ? t("按证券代码对齐", "Matched by ticker") : t("已入选 / 目标数", "Selected / target")}
            </span>
          </div>
          <div className={compare ? "scores dual" : "scores"}>
            {rows
              .slice()
              .sort((a, b) => Number(direction(a) === 4 && compare) - Number(direction(b) === 4 && compare))
              .slice(0, 5)
              .map((r) => (
                <div className="score" key={r.ts_code}>
                  <span className="rank">{r.rank ?? "—"}</span>
                  <span>{r.ts_code}</span>
                  <div className="track">
                    {(compare ? [r.score, r.score_confirmed] : [r.score]).map((s, i) => (
                      <i
                        key={i}
                        style={{
                          width: (Math.abs(s ?? 0) / max) * 100 + "%",
                        }}
                      />
                    ))}
                  </div>
                  <b>{compare ? "→ " + (r.rank_confirmed ?? "—") : fmt(r.score, 3)}</b>
                </div>
              ))}
          </div>
          <div className="meta" style={{ marginTop: 20 }}>
            {compare
              ? t("分数绝对值 · 绿色为盘中，蓝色为盘后", "Score magnitude · green live / blue confirmed")
              : t("条形长度表示排序分数绝对值", "Bar length shows absolute score")}
          </div>
        </section>
        <Summary
          t={t}
          title={entry.strategy_label || q.strategy}
          info={q.batch + " · " + (entry.model_version?.slice(0, 10) ?? "—")}
          status={
            compare
              ? summary.replay
                ? t("重放通过", "Replay matched")
                : t("待验证", "Unverified")
              : t("已发布", "Published")
          }
          stats={
            compare
              ? [
                  [t("共同入选", "Overlap"), first.length - count(2)],
                  [t("名次变化", "Reordered"), count(3)],
                  [t("差异单元格", "Changed cells"), summary.changed_cells],
                  [t("发布时刻", "Published"), time(entry.published_at)],
                ]
              : [
                  [t("信号时点", "Signal"), clock(q.slot)],
                  [t("发布时刻", "Published"), time(entry.published_at)],
                  [t("昨日无排名", "No prior rank"), count(4)],
                  [t("空缺名额", "Unfilled"), q.top - first.length],
                ]
          }
        />
      </div>
      <Table
        t={t}
        title={compare ? t("两份名单", "List comparison") : t("选股明细", "Signal details")}
        tools={<Switch current={filter} labels={labels} onChange={setFilter} />}
        heads={
          compare
            ? [
                t("代码", "Ticker"),
                t("变化", "Change"),
                t("盘中排名", "Live rank"),
                t("晚间排名", "Final rank"),
                t("盘中分数", "Live score"),
                t("晚间分数", "Final score"),
                t("价差", "Price Δ"),
                t("成交额差", "Turnover Δ"),
                t("特征差异数", "Changed features"),
              ]
            : [
                t("代码", "Ticker"),
                t("排名", "Rank"),
                t("昨日排名", "Prior"),
                t("原始分数", "Raw"),
                t("排序分数", "Score"),
                t("信号价", "Price"),
                t("当日涨跌", "Return"),
              ]
        }
        rows={rows
          .filter((r) => !filter || direction(r) === filter)
          .map((r) =>
            compare
              ? [
                  r.ts_code,
                  labels[direction(r)],
                  r.rank,
                  r.rank_confirmed,
                  fmt(r.score),
                  fmt(r.score_confirmed),
                  priceDelta(r),
                  r.session_amount != null && r.session_amount_confirmed != null
                    ? fmt(r.session_amount_confirmed - r.session_amount, 0)
                    : "—",
                  r.changes,
                ]
              : [
                  r.ts_code,
                  r.rank,
                  r.previous_rank,
                  fmt(r.pred),
                  fmt(r.score),
                  fmt(r.signal_price, 2),
                  pct(r.daily_return),
                ],
          )}
      />
      {compare && !!summary.changed_cells && (
        <Table
          t={t}
          title={t("特征差异", "Feature changes")}
          heads={[t("特征", "Feature"), t("证券数", "Stocks")]}
          rows={Object.entries(summary.changed_columns ?? {}).sort((a, b) => b[1] - a[1])}
        />
      )}
    </>
  );
}

export function Results(props: Props) {
  const { entry, q, t, entries } = props;
  const [period, setPeriod] = useState(0);
  const [filter, setFilter] = useState({
    online: 0,
    comparison: 0,
    backtest: 0,
  });
  const [date, chooseDay] = useState({ version: "", day: "" });
  const day = entry.version === date.version ? date.day : undefined;
  const key = [entry.version, choiceFor(entry, q)?.id, day].join("/");
  const [data, save] = useState<{
    key: string;
    series?: Series[];
    signal?: Signal;
    error?: boolean;
  }>();
  useEffect(() => {
    const ctrl = new AbortController();
    async function fetchResults() {
      const result = await detail(entry, q, ctrl.signal, day);
      if (ctrl.signal.aborted) return;
      if ("rows" in result) {
        save({ key, signal: result });
        return;
      }
      const seen = new Set([entry.strategy]);
      const peers = entries.filter((r) => {
        if (
          seen.has(r.strategy) ||
          r.view !== "backtest" ||
          r.slot !== q.slot ||
          r.day !== entry.day ||
          r.batch !== q.batch ||
          r.protocol_version !== 1 ||
          r.filters.length !== entry.filters.length ||
          !entry.filters.every((f) => r.filters.some((peer) => peer.key === f.key)) ||
          !choiceFor(r, q)
        )
          return false;
        seen.add(r.strategy);
        return true;
      });
      const others = await Promise.allSettled(
        peers.map(async (p) => ({
          entry: p,
          history: (await detail(p, q, ctrl.signal)) as History,
        })),
      );
      if (!ctrl.signal.aborted)
        save({
          key,
          series: [
            { entry, history: result },
            ...others.flatMap((o) => (o.status === "fulfilled" ? [o.value] : [])),
          ],
        });
    }
    fetchResults().catch(() => {
      if (!ctrl.signal.aborted) save({ key, error: true });
    });
    return () => ctrl.abort();
  }, [key, entries]);
  if (key !== data?.key || data.error)
    return (
      <div className="panel waiting" role="status">
        {key === data?.key
          ? t("读取失败，请刷新结果", "Could not load. Refresh results.")
          : t("读取中…", "Loading…")}
      </div>
    );
  return data.series ? (
    <Research
      series={data.series}
      props={props}
      setDay={(day) => chooseDay({ day, version: entry.version })}
      {...{ period, setPeriod }}
    />
  ) : (
    <Signals
      data={data.signal!}
      props={props}
      filter={filter[q.view]}
      setFilter={(n) => setFilter({ ...filter, [q.view]: n })}
    />
  );
}
