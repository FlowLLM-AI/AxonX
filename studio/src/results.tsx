import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  read,
  type Account,
  detail,
  type History,
  type Signal,
  type Rank,
} from "./api";
import { choiceFor, type Value, type Query, type Entry } from "./selection";
import { clock, dayText, type Translate } from "./format";

type Props = {
  entry: Entry;
  q: Query;
  entries: Entry[];
  t: Translate;
};

const colors = ["var(--glow)", "var(--blue)", "var(--gold)", "var(--base)"];
const fmt = (n?: number | null, digits = 4) =>
  n == null || !Number.isFinite(n) ? "—" : n.toFixed(digits);
const pct = (n?: number | null) =>
  n == null ? "—" : (n > 0 ? "+" : "") + (100 * n).toFixed(2) + "%";
const time = (s: string) =>
  new Date(s).toLocaleTimeString("en-GB", { timeZone: "Asia/Shanghai" });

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
      <svg
        className="mesh"
        aria-hidden="true"
        viewBox="0 0 400 200"
        preserveAspectRatio="none"
      >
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
                <td colSpan={heads.length}>
                  {t("暂无记录", "No matching records")}
                </td>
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
        <button
          key={s}
          aria-pressed={i === current}
          onClick={() => onChange(i)}
        >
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
  pick,
  t,
}: {
  lines: { name: string; id: string; values: number[] }[];
  dates: string[];
  select: (id: string) => void;
  pick: (day: string) => void;
  t: Translate;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(756);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize(Math.max(240, Math.round(e.contentRect.width))),
    );
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  const [hover, setHover] = useState<number>();
  const at =
    hover === undefined ? undefined : Math.min(dates.length - 1, hover);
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
        aria-label={t(
          "净值曲线，使用左右键查看",
          "Equity curve, use arrow keys",
        )}
        onClick={() => {
          if (at !== undefined) pick(dates[at]);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && at !== undefined) pick(dates[at]);
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            setHover(
              Math.max(
                0,
                Math.min(
                  dates.length - 1,
                  (at ?? dates.length - 1) + (e.key === "ArrowRight" ? 1 : -1),
                ),
              ),
            );
          }
        }}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          setHover(
            Math.round(
              Math.min(
                1,
                Math.max(
                  0,
                  (((e.clientX - b.left) / b.width) * width - 62) / plotWidth,
                ),
              ) *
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
                <path
                  stroke="var(--line)"
                  strokeDasharray="4 4"
                  d={"M62 " + y(v) + " h" + plotWidth}
                />
                <text
                  x={52}
                  y={y(v) + 4}
                  textAnchor="end"
                  fontSize={12}
                  fill="var(--muted)"
                >
                  {(v * 100).toFixed(decimals)}%
                </text>
              </g>
            );
          })}
          {Array.from(
            new Set([0, Math.floor(dates.length / 2), dates.length - 1]),
          ).map((i) => (
            <text
              key={i}
              x={x(i)}
              y={213}
              fontSize={12}
              textAnchor={
                !i ? "start" : i === dates.length - 1 ? "end" : "middle"
              }
              fill="var(--muted)"
            >
              {dayText(dates[i])}
            </text>
          ))}
          {lines.map((line, j) => {
            const d =
              "M" + line.values.map((v, i) => x(i) + "," + y(v)).join(" L");
            return (
              <g key={line.id}>
                {j === 0 && dates.length > 1 && (
                  <path
                    d={d + " L" + (width - 14) + " 185 L62 185 Z"}
                    fill="url(#area)"
                  />
                )}
                {dates.length === 1 && (
                  <circle
                    r={4}
                    cx={x(0)}
                    cy={y(line.values[0])}
                    fill={colors[j % 4]}
                  />
                )}
                <path
                  d={d}
                  stroke={colors[j % 4]}
                  fill="none"
                  strokeWidth={j ? 1.8 : 2.8}
                  strokeLinejoin="round"
                />
                {at !== undefined && (
                  <circle
                    r={4}
                    fill={colors[j % 4]}
                    cx={x(at)}
                    cy={y(line.values[at])}
                  />
                )}
              </g>
            );
          })}
          {at !== undefined && (
            <path
              d={"M" + x(at) + " 9 v176"}
              stroke="var(--muted)"
              strokeDasharray="3 4"
            />
          )}
        </svg>
        {at !== undefined && (
          <div
            className="tip"
            style={at < dates.length / 2 ? { right: "3%" } : { left: "8%" }}
          >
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

const keyFor = (a: Account) =>
  [a.task_name, a.task_id, a.choice.choice_id].join("/");
const labelFor = (a: Account) =>
  a.task_id.slice(-6) +
  " · " +
  Object.entries(a.choice)
    .filter(([k]) => k !== "choice_id")
    .map(([k, v]) => k + " " + v)
    .join(" · ");
function Research({ entries, q, t }: Props) {
  const [period, setPeriod] = useState(0),
    [sort, order] = useState("gain"),
    [offset, page] = useState(0);
  const [filters, narrow] = useState<Record<string, Value>>({});
  const [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [result, show] = useState<{ items: Account[]; total: number }>();
  const [selected, choose] = useState<Account[]>([]),
    [active, activate] = useState(""),
    [day, setDay] = useState("");
  const [curves, plot] = useState<History[]>([]),
    [account, display] = useState<History>();
  const [problem, fail] = useState(""),
    [benchmark, setBenchmark] = useState("");
  const range = [undefined, 20, 60, 120][period];
  const focus = selected.find((a) => keyFor(a) === active) ?? selected[0];
  const options = new Map<string, Set<Value>>();
  for (const item of entries.filter(
    (e) =>
      e.view === "backtest" && e.slot === q.slot && e.strategy === q.strategy,
  ))
    for (const f of item.filters) {
      const values = options.get(f.key) ?? new Set<Value>();
      item.choices.forEach((c) => values.add(c[f.key]));
      options.set(f.key, values);
    }
  useEffect(() => {
    const ctrl = new AbortController();
    show(undefined);
    fail("");
    read<{ items: Account[]; total: number }>(
      "list_accounts",
      {
        strategy: q.strategy,
        slot: q.slot,
        filters,
        sort,
        period: range,
        start: start.replaceAll("-", "") || undefined,
        end: end.replaceAll("-", "") || undefined,
        limit: 20,
        offset,
      },
      ctrl.signal,
    )
      .then((r) => {
        if (!ctrl.signal.aborted) show(r);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail("list");
      });
    return () => ctrl.abort();
  }, [q.strategy, q.slot, filters, sort, range, offset, start, end]);
  function history(a: Account, signal: AbortSignal, date?: string) {
    return read<History>(
      "get_studio_data",
      {
        view: "backtest",
        task_name: a.task_name,
        task_id: a.task_id,
        choice_id: a.choice.choice_id,
        section: date === undefined ? "curve" : "detail",
        day: date || undefined,
        period: range,
        start: start.replaceAll("-", "") || undefined,
        end: end.replaceAll("-", "") || undefined,
      },
      signal,
    );
  }
  useEffect(() => {
    const ctrl = new AbortController();
    plot([]);
    fail("");
    Promise.all(selected.map((a) => history(a, ctrl.signal)))
      .then((h) => {
        if (!ctrl.signal.aborted) plot(h);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail("chart");
      });
    return () => ctrl.abort();
  }, [selected, range, start, end]);
  useEffect(() => {
    display(undefined);
    if (!focus) return;
    const ctrl = new AbortController();
    history(focus, ctrl.signal, day)
      .then((h) => {
        if (!ctrl.signal.aborted) display(h);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail("detail");
      });
    return () => ctrl.abort();
  }, [focus, day, range, start, end]);
  const columns = [
    "gain",
    "drawdown",
    "sharpe",
    "turnover",
    "growth",
    "transaction_cost",
    "win_rate",
  ];
  const names = [
    t("收益", "Return"),
    t("最大回撤", "Drawdown"),
    t("夏普", "Sharpe"),
    t("换手率", "Turnover"),
    t("年化", "CAGR"),
    t("费用", "Cost"),
    t("日胜率", "Win rate"),
  ];
  const dates = account?.daily.map((d) => d.trade_date) ?? [];
  const current = account?.daily.find((r) => r.trade_date === account.day);
  const lines = curves.flatMap((h, i) =>
    selected[i] && h.daily.map((d) => d.trade_date).join() === dates.join()
      ? [
          {
            name: labelFor(selected[i]),
            id: keyFor(selected[i]),
            values: h.daily.map((r) => r.net_value / h.base - 1),
          },
        ]
      : [],
  );
  const reference = account?.benchmarks?.[benchmark];
  const missing = reference?.some((v) => v == null);
  const mismatch = lines.length < curves.length;
  if (reference && !missing) {
    let net = 1;
    lines.push({
      name: benchmark,
      id: "reference",
      values: reference.map((v) => (net *= 1 + (v ?? 0)) - 1),
    });
  }
  return (
    <>
      <section className="panel section">
        <Switch
          labels={[t("全部", "All"), "20D", "60D", "120D"]}
          current={period}
          onChange={(n) => {
            setPeriod(n);
            page(0);
            setDay("");
          }}
        />
        <label>
          {t("起始", "Start")}{" "}
          <input
            type="date"
            value={start}
            max={end || undefined}
            onChange={(e) => {
              setStart(e.target.value);
              setDay("");
              page(0);
            }}
          />
        </label>
        <label>
          {t("截止", "End")}{" "}
          <input
            type="date"
            min={start || undefined}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setDay("");
              page(0);
            }}
          />
        </label>
        {[...options]
          .filter(([, set]) => set.size > 1)
          .map(([k, set]) => (
            <label key={k}>
              {k}{" "}
              <select
                className="pick"
                value={JSON.stringify(filters[k]) ?? ""}
                onChange={(e) => {
                  const copy = { ...filters };
                  if (e.target.value) copy[k] = JSON.parse(e.target.value);
                  else delete copy[k];
                  narrow(copy);
                  page(0);
                }}
              >
                <option value="">{t("全部", "All")}</option>
                {[...set].map((v) => (
                  <option key={JSON.stringify(v)} value={JSON.stringify(v)}>
                    {String(v)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        <select
          className="pick"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            page(0);
          }}
        >
          {columns.map((k, i) => (
            <option key={k} value={k}>
              {names[i]} ↓
            </option>
          ))}
        </select>
      </section>
      {problem && (
        <p>
          {t("读取结果失败", "Unable to read results")} · {problem}
        </p>
      )}
      {result && (
        <Table
          t={t}
          title={t("账户", "Accounts") + " · " + result.total}
          heads={[t("组合", "Settings"), t("区间", "Interval"), ...names]}
          tools={
            <>
              <button disabled={!offset} onClick={() => page(offset - 20)}>
                ←
              </button>
              {1 + offset / 20}
              <button
                disabled={offset + 20 >= result.total}
                onClick={() => page(offset + 20)}
              >
                →
              </button>
            </>
          }
          rows={result.items.map((a) => {
            const id = keyFor(a),
              on = selected.some((s) => keyFor(s) === id);
            return [
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    choose(
                      on
                        ? selected.filter((s) => keyFor(s) !== id)
                        : [...selected, a],
                    );
                    setDay("");
                    if (!on) activate(id);
                  }}
                />
                {labelFor(a)}
              </label>,
              a.start + " – " + a.end,
              ...columns.map((k) =>
                k === "sharpe" ? fmt(a.metrics[k]) : pct(a.metrics[k]),
              ),
            ];
          })}
        />
      )}
      {selected.map((a) => (
        <button
          className="link"
          key={keyFor(a)}
          disabled={a === focus}
          onClick={() => {
            activate(keyFor(a));
            setDay("");
          }}
        >
          {labelFor(a)}
        </button>
      ))}
      {account && current && (
        <>
          <section className="panel section">
            <b>
              {dates[0]} – {dates.at(-1)} · {dates.length}D · 252D
            </b>
            <select
              value={benchmark}
              onChange={(e) => setBenchmark(e.target.value)}
            >
              <option value="">{t("基准", "Benchmark")}</option>
              {Object.keys(account.benchmarks ?? {}).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {benchmark && (
              <span>
                {" "}
                IR {fmt(account.metrics["ir_" + benchmark])} ·{" "}
                {account.metrics["coverage_" + benchmark] ?? 0}/{dates.length}
              </span>
            )}
            {mismatch && (
              <p>
                {t(
                  "交易日不一致，点击账户分别查看。",
                  "Trading dates differ. Select each account separately.",
                )}
              </p>
            )}
            {lines.length > 0 && (
              <Chart
                lines={lines}
                dates={dates}
                select={(id) => {
                  if (id !== "reference") activate(id);
                }}
                pick={setDay}
                t={t}
              />
            )}
            <select
              value={account.day}
              onChange={(e) => setDay(e.target.value)}
            >
              {dates.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <p>
              {t("净值", "NAV")} {fmt(current.net_value)} · {t("现金", "Cash")}{" "}
              {fmt(current.cash)}
            </p>
          </section>
          <Table
            t={t}
            title={t("持仓", "Positions")}
            heads={["Ticker", "Units", "Value"]}
            rows={account.positions.map((p) => [
              p.ts_code,
              fmt(p.shares ?? p.units),
              fmt(p.value ?? p.market_value),
            ])}
          />
          <Table
            t={t}
            title={t("订单", "Orders")}
            heads={["Ticker", "Side", "Amount", "Fee", "Status", "Reason"]}
            rows={account.orders.map((o) => [
              o.ts_code,
              o.side,
              fmt(o.notional ?? o.amount),
              fmt(o.fee),
              o.status,
              o.reason,
            ])}
          />
          {account.trades && (
            <Table
              t={t}
              title={t("平仓", "Closed trades")}
              heads={["Ticker", "Entry", "Exit", "Return", "Fee"]}
              rows={account.trades.map((o) => [
                o.ts_code,
                o.entry_date,
                o.exit_date,
                pct(o.realized_return),
                fmt(o.fee),
              ])}
            />
          )}
        </>
      )}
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
    ? [
        t("全部", "All"),
        t("调入", "In"),
        t("调出", "Out"),
        t("调序", "Moved"),
        t("不变", "Same"),
      ]
    : [
        t("全部", "All"),
        t("上升", "Up"),
        t("下降", "Down"),
        t("不变", "Same"),
        t("无昨排", "Unranked"),
      ];
  const count = (i: number) => rows.filter((r) => direction(r) === i).length;
  const max = Math.max(
    0.000001,
    ...rows.flatMap((r) => [
      Math.abs(r.score ?? 0),
      Math.abs(r.score_confirmed ?? 0),
    ]),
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
            <h2>
              {compare
                ? t("排名变化", "Rank changes")
                : t("当日排名", "Ranked signals")}
            </h2>
            <span className="mark">
              {dayText(q.day)} · {clock(q.slot)}
            </span>
          </div>
          <div className="flex hero">
            <span className="number">
              {compare
                ? count(1) +
                  " " +
                  t("进", "in") +
                  " · " +
                  count(2) +
                  " " +
                  t("出", "out")
                : first.length + " / " + q.top}
            </span>
            <span className="meta">
              {compare
                ? t("按证券代码对齐", "Matched by ticker")
                : t("已入选 / 目标数", "Selected / target")}
            </span>
          </div>
          <div className={compare ? "scores dual" : "scores"}>
            {rows
              .slice()
              .sort(
                (a, b) =>
                  Number(direction(a) === 4 && compare) -
                  Number(direction(b) === 4 && compare),
              )
              .slice(0, 5)
              .map((r) => (
                <div className="score" key={r.ts_code}>
                  <span className="rank">{r.rank ?? "—"}</span>
                  <span>{r.ts_code}</span>
                  <div className="track">
                    {(compare ? [r.score, r.score_confirmed] : [r.score]).map(
                      (s, i) => (
                        <i
                          key={i}
                          style={{
                            width: (Math.abs(s ?? 0) / max) * 100 + "%",
                          }}
                        />
                      ),
                    )}
                  </div>
                  <b>
                    {compare
                      ? "→ " + (r.rank_confirmed ?? "—")
                      : fmt(r.score, 3)}
                  </b>
                </div>
              ))}
          </div>
          <div className="meta" style={{ marginTop: 20 }}>
            {compare
              ? t(
                  "分数绝对值 · 绿色为盘中，蓝色为盘后",
                  "Score magnitude · green live / blue confirmed",
                )
              : t(
                  "条形长度表示排序分数绝对值",
                  "Bar length shows absolute score",
                )}
          </div>
        </section>
        <Summary
          t={t}
          title={entry.strategy_label || q.strategy}
          info={
            entry.task_id.slice(-8) +
            " · " +
            (entry.model_version?.slice(0, 10) ?? "—")
          }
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
        title={
          compare
            ? t("两份名单", "List comparison")
            : t("选股明细", "Signal details")
        }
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
      {data.unavailable ? (
        <p>{data.unavailable}</p>
      ) : (
        <Table
          t={t}
          title={t("模拟调仓", "Simulated rebalance")}
          heads={
            compare
              ? ["Ticker", "Live", "Reason", "Confirmed", "Reason (final)"]
              : ["Ticker", "Action", "Reason"]
          }
          rows={data.rebalance.map((a) =>
            compare
              ? [
                  a.ts_code,
                  a.action,
                  a.reason,
                  a.action_confirmed,
                  a.reason_confirmed,
                ]
              : [a.ts_code, a.action, a.reason],
          )}
        />
      )}
      {compare && !!summary.changed_cells && (
        <Table
          t={t}
          title={t("特征差异", "Feature changes")}
          heads={[t("特征", "Feature"), t("证券数", "Stocks")]}
          rows={Object.entries(summary.changed_columns ?? {}).sort(
            (a, b) => b[1] - a[1],
          )}
        />
      )}
    </>
  );
}

function Session(props: Props) {
  const { entry, q, t } = props;
  const [data, set] = useState<Signal>();
  const [failed, fail] = useState(false);
  const [filter, setFilter] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    detail(entry, q, ctrl.signal)
      .then((r) => {
        if (!ctrl.signal.aborted && "rows" in r) set(r);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [entry, q]);
  return data ? (
    <Signals data={data} props={props} filter={filter} setFilter={setFilter} />
  ) : (
    <p>{failed ? t("无法读取", "Unavailable") : t("加载中", "Loading")}</p>
  );
}
export function Results(props: Props) {
  return props.q.view === "backtest" ? (
    <Research {...props} />
  ) : (
    <Session
      key={
        props.entry.task_id + "/" + choiceFor(props.entry, props.q)?.choice_id
      }
      {...props}
    />
  );
}
