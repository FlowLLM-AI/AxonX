import { useState, useEffect, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRightLeft,
  Calendar,
  ChartLine,
  ChevronDown,
  LockKeyhole,
  Moon,
  Sun,
  Clock3,
} from "lucide-react";
import {
  parseHash,
  selectionHash,
  strategyLabels,
  resolve,
  shared,
  type Query,
  type Entry,
  type View,
} from "./selection";
import { read, type Report } from "./api";
import { ReportBlocks } from "./reports";
import { Schedules } from "./schedules";
import { Results } from "./results";
import { clock, dayText, type Translate } from "./format";
import "./style.css";

const icons = {
  backtest: ChartLine,
  online: Activity,
  comparison: ArrowRightLeft,
};
const labels: Record<string, string[]> = {
  strategy: ["模型方案", "Model"],
  batch: ["批次", "Batch"],
  slot: ["信号时点", "Signal"],
  pool: ["股票池", "Universe"],
  ema: ["排序策略", "Ranking"],
  top: ["Top N", "Top N"],
  day: ["交易日", "Trading day"],
  view: ["页面", "View"],
};
const titles: Record<View, string[]> = {
  backtest: ["离线研究", "Research"],
  online: ["在线预测", "Predictions"],
  comparison: ["晚间对比", "Evening review"],
};
function App() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [en, language] = useState(localStorage.lang === "en");
  const [dark, theme] = useState(localStorage.theme === "dark");
  const [revision, refresh] = useState(0);
  const [reports, setReports] = useState<Report[]>([]);
  const [selection, setSelection] = useState(() =>
    parseHash(location.hash),
  );
  const [allTasks, showAllTasks] = useState(false);
  useEffect(() => {
    const restore = () => setSelection(parseHash(location.hash));
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  const t: Translate = (cn, eng) => (en ? eng : cn);
  const lang = Number(en);
  const { q, fields, tabs, valid, entry, latest, portfolio } = resolve(
    entries,
    selection.wanted,
    selection.keep,
  );
  useEffect(() => {
    if (entry && valid) history.replaceState(null, "", selectionHash(q));
  }, [entry, valid, selection]);
  const title = titles[q.view]?.[lang] || "Studio";
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
    document.documentElement.classList.toggle("dark", dark);
    document.title = title + " · AxonX Studio";
    localStorage.lang = en ? "en" : "zh";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark, en, title]);
  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);
    read<Entry[]>("list_studio_options", {}, ctrl.signal)
      .then((rows) => {
        if (ctrl.signal.aborted) return;
        setEntries(rows);
        setError(false);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [revision]);
  useEffect(() => {
    const ctrl = new AbortController();
    setReports([]);
    read<Report[]>(
      "list_task_runs",
      {
        include_reports: true,
        ...(allTasks
          ? { limit: 30 }
          : { strategy: q.strategy, batch: q.batch, slot: q.slot, limit: 10 }),
      },
      ctrl.signal,
    )
      .then((rows) => {
        if (!ctrl.signal.aborted) setReports(rows);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [revision, q.strategy, q.batch, q.slot, allTasks]);
  const change = (patch: Partial<Query>, keep = false) => {
    const next = resolve(entries, { ...q, ...patch }, keep);
    history.pushState(null, "", selectionHash(next.q));
    setSelection({ wanted: next.q, keep: true });
  };
  const names = strategyLabels(entries);
  const formatted = (k: string, value: unknown) => {
    const s = String(value);
    const spec = entry?.filters.find((f) => f.key === k);
    if (spec?.labels && Object.hasOwn(spec.labels, s)) return spec.labels[s];
    if (k === "strategy") return names.get(s) ?? s;
    if (k === "day") return dayText(s);
    if (k === "slot") return clock(s);
    if (k === "ema")
      return value ? "EMA " + s + "%" : t("原始分数", "Raw score");
    if (k === "top") return "Top " + s;
    if (k === "pool" && s === "all") return t("全市场", "All stocks");
    if (k === "pool" && s === "hs300") return t("沪深 300", "CSI 300");
    return s + (spec?.unit ?? "");
  };
  function picker(k: string) {
    const values = fields[k],
      label =
        labels[k]?.[lang] ??
        entry?.filters.find((f) => f.key === k)?.label ??
        k,
      current = values.indexOf(q[k]);
    return (
      <label key={k} className="selector">
        <span>{k === "day" ? <Calendar className="ico" /> : label}</span>
        <select
          id={k}
          className="pick"
          aria-label={label}
          value={current}
          onChange={(e) =>
            change({ [k]: values[Number(e.target.value)] }, k === "day")
          }
        >
          {current < 0 && (
            <option value={-1} disabled>
              {formatted(k, q[k])} · {t("暂无", "Unavailable")}
            </option>
          )}
          {values.map((v, i) => (
            <option value={i} key={i}>
              {formatted(k, v)}
            </option>
          ))}
        </select>
        <ChevronDown className="ico" />
      </label>
    );
  }
  function bar(keys: readonly string[], kind: string) {
    const shown = keys.filter(
      (k) =>
        fields[k].length > 1 || (fields[k].length && !fields[k].includes(q[k])),
    );
    return shown.length > 0 ? (
      <div
        className={"filters " + kind}
        style={{ "--fields": shown.length } as CSSProperties}
      >
        {shown.map(picker)}
      </div>
    ) : null;
  }
  const fixed = [...shared, ...portfolio]
    .filter(
      (k) => fields[k].length === 1 && fields[k][0] === q[k] && q[k] !== null,
    )
    .map((k) => formatted(k, q[k]))
    .join(" · ");
  const waiting = !!entries.length && !entry && q.view === "comparison";
  const supported = entries.some((row) => row.protocol_version === 1);
  const missing = error || !entries.length || !valid;
  return (
    <>
      <header>
        <div className="frame head">
          <div className="brand">
            <img src="/axonx-logo.svg" alt="AxonX" />
            <span>Studio</span>
          </div>
          <nav>
            {tabs.map((v) => {
              const I = icons[v];
              return (
                <button
                  key={v}
                  className="flex"
                  aria-current={v === q.view}
                  onClick={() => change({ view: v }, true)}
                >
                  <I className="ico" />
                  {titles[v][lang]}
                </button>
              );
            })}
          </nav>
          <span className="pill lock">
            <LockKeyhole className="ico" />
            {t("只读", "Read only")}
          </span>
          <div className="tools">
            <button onClick={() => language(!en)}>{t("EN", "中文")}</button>
            <button
              aria-label={t("切换明暗主题", "Toggle theme")}
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun className="ico" /> : <Moon className="ico" />}
            </button>
          </div>
        </div>
      </header>
      <main className="frame">
        {supported && (
          <div className="page">
            <div className="lead">
              <h1>
                {title} {fixed && <span className="fixed">{fixed}</span>}
              </h1>
              {q.view && q.view !== "backtest" && (
                <div className="date">{picker("day")}</div>
              )}
            </div>
            {bar(shared, "global")}
            {bar(portfolio, "local")}
          </div>
        )}
        {busy || missing ? (
          <section className="panel waiting" role="status">
            <Clock3 className="ico" />
            <h2>
              {busy
                ? t("正在读取结果", "Loading results")
                : error
                  ? t("无法连接查询服务", "Cannot reach the query service")
                  : entries.length && !supported
                    ? t("暂不支持该结果版本", "Unsupported result version")
                    : waiting
                      ? t("等待晚间确认", "Awaiting confirmation")
                      : !entries.length
                        ? t("还没有已发布的结果", "No published results")
                        : t(
                            "当前组合暂无结果",
                            "No results for this selection",
                          )}
            </h2>
            {!busy && (
              <>
                <p>
                  {latest
                    ? t("最近发布于 ", "Last published ") + dayText(latest)
                    : t(
                        "此页面只展示后端已发布的数据。",
                        "Only published results are shown here.",
                      )}
                </p>
                {entry && !valid && !error ? (
                  <button onClick={() => change(entry.choices[0])}>
                    {t("查看可用组合", "Show available settings")}
                  </button>
                ) : (
                  <button onClick={() => refresh(revision + 1)}>
                    {t("刷新", "Refresh")}
                  </button>
                )}
              </>
            )}
          </section>
        ) : (
          entry && (
            <Results
              {...{ entry, q, entries, t }}
              select={(strategy) => change({ strategy }, true)}
            />
          )
        )}
        <Schedules revision={revision} t={t} />
        {(!!reports.length || !!entries.length) && (
          <details className="panel details">
            <summary>
              {t("任务记录", "Task history")} · {reports.length}
            </summary>
            <button className="link" onClick={() => showAllTasks(!allTasks)}>
              {allTasks
                ? t("仅看本方案", "Current selection")
                : t("查看所有任务", "All tasks")}
            </button>
            {reports.map((r) => (
              <div className="meta" key={r.task_id}>
                <b>
                  {[r.task_name, r.strategy, r.batch, r.slot && clock(r.slot)]
                    .filter(Boolean)
                    .join(" · ")}
                </b>{" "}
                {r.trigger === "scheduled"
                  ? r.schedule_name
                  : t("手动", "Manual")}{" "}
                · {r.stage} · {r.status} {r.error}
                <code>{r.task_id}</code>
                <time>
                  {new Date(r.updated).toLocaleString(en ? "en-GB" : "zh-CN")}
                </time>
                <ReportBlocks report={r} t={t} />
              </div>
            ))}
          </details>
        )}
      </main>
      <footer className="frame spread">
        <span className="pill">AxonX Studio</span>
        <button className="link" onClick={() => refresh(revision + 1)}>
          {t("刷新结果", "Refresh results")}
        </button>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
