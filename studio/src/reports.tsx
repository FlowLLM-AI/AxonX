import { useEffect, useState } from "react";
import { read, type Ref } from "./api";
import type { Report, Block } from "./api";
import type { Translate } from "./format";

function display(v: unknown, unit = "") {
  if (v == null) return "—";
  return (
    (typeof v === "number"
      ? v.toLocaleString(undefined, { maximumSignificantDigits: 7 })
      : String(v)) + unit
  );
}

function Card({ block: b }: { block: Block }) {
  if (b.type === "metric")
    return (
      <div className="measure">
        <span>{b.label}</span>
        <strong>{display(b.value, b.unit)}</strong>
      </div>
    );
  if (b.type === "line") {
    // Older reports can have localized text. Keep it on the card and use the stable key in the SVG.
    const label = /\p{Script=Han}/u.test(b.label)
      ? b.key.replaceAll("_", " ")
      : b.label;
    const unit = /\p{Script=Han}/u.test(b.unit ?? "") ? "" : b.unit;
    const values = b.y.filter((v): v is number => v !== null);
    const low = Math.min(...values),
      high = Math.max(...values);
    const points = b.y.map((v, i) =>
      v === null
        ? null
        : [
            4 + (252 * (b.x[i] - b.x[0])) / (b.x.at(-1)! - b.x[0] || 1),
            high === low ? 31 : 57 - (52 * (v - low)) / (high - low),
          ],
    );
    const path = points
      .map((p, i) => (p ? (points[i - 1] ? "L" : "M") + p.join(",") : ""))
      .join(" ");
    return (
      <div className="measure">
        <span>{b.label}</span>
        <strong>{display(b.y.at(-1), b.unit)}</strong>
        <svg viewBox="0 0 260 64" role="img" lang="en" aria-label={label}>
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {points.map(
            (p, i) =>
              p && (
                <circle
                  key={i}
                  cx={p[0]}
                  cy={p[1]}
                  r={
                    points.length < 50 || (!points[i - 1] && !points[i + 1])
                      ? 2.5
                      : 0.6
                  }
                  fill="currentColor"
                >
                  <title>{`${b.x[i]} · ${display(b.y[i], unit)}`}</title>
                </circle>
              ),
          )}
        </svg>
        <small className="spread">
          <span>{b.x[0]}</span>
          <span>{b.x.at(-1)}</span>
        </small>
      </div>
    );
  }
  if (b.type === "table")
    return (
      <div className="block-table">
        <b>{b.label}</b>
        <table>
          <thead>
            <tr>
              {b.columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i}>
                {b.columns.map((c) => (
                  <td key={c.key}>{display(row[c.key], c.unit)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return null;
}

export function ReportBlocks({
  report: r,
  t,
}: {
  report: Report;
  t: Translate;
}) {
  const [open, setOpen] = useState(false);
  const [ref, go] = useState<Ref>(r);
  const [group, groupBy] = useState("features"),
    [search, find] = useState(""),
    [kind, filter] = useState(""),
    [offset, page] = useState(0);
  const [row, show] = useState<Report>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    if (ref.task_id !== row?.task_id) show(undefined);
    fail(false);
    read<Report[]>(
      "list_task_runs",
      {
        task_name: ref.task_name,
        task_id: ref.task_id,
        include_reports: true,
        group,
        search,
        representation: kind || undefined,
        field_offset: offset,
      },
      c.signal,
    )
      .then(([item]) => {
        if (!c.signal.aborted) {
          show(item);
          fail(!item);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [ref, open, group, search, kind, offset, r.updated]);
  const link = (name: string, to: Ref) => (
    <button
      className="link"
      key={name}
      onClick={() => {
        page(0);
        go(to);
      }}
    >
      {name} · {to.task_id}
    </button>
  );
  return (
    <details className="meta" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {r.plugin} · {r.task_name} · {r.status} {r.error} ·{" "}
        {r.schedule_name ?? r.trigger} · {new Date(r.updated).toLocaleString()}
      </summary>
      {failed && <p>{t("暂时无法读取", "Unavailable")}</p>}
      {row && (
        <>
          <p>
            {row.task_name} · {row.task_id} · {row.status} ·{" "}
            {(
              (Date.parse(row.finished ?? row.updated) -
                Date.parse(row.started)) /
              1000
            ).toFixed(2)}
            s {row.force && " · force"}
          </p>
          {row.market_snapshot && (
            <p>
              {t("行情快照", "Market snapshot")} · {row.market_snapshot}
            </p>
          )}
          {row.task_id !== r.task_id && link(t("返回", "Back"), r)}
          {Object.entries(row.upstream).map(([name, to]) => link(name, to))}
          {row.reused_from &&
            link(t("复用来源", "Reused from"), row.reused_from)}
          <p>
            {Object.entries(row.progress)
              .map(([k, v]) => k + " " + v)
              .join(" · ")}
          </p>
          {row.counts && (
            <>
              {Object.entries(row.counts).map(([k, n]) => (
                <button
                  key={k}
                  disabled={k === group}
                  onClick={() => {
                    groupBy(k);
                    filter("");
                    page(0);
                  }}
                >
                  {k} ({n})
                </button>
              ))}
              <input
                placeholder={t("搜索字段", "Find field")}
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  page(0);
                }}
              />
              {group === "features" && (
                <select
                  value={kind}
                  onChange={(e) => {
                    filter(e.target.value);
                    page(0);
                  }}
                >
                  <option value="">{t("全部", "All")}</option>
                  <option>dense</option>
                  <option>sparse</option>
                </select>
              )}
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "#",
                        "Field",
                        "Type",
                        "Shape",
                        "Representation",
                        "Description",
                      ].map((v) => (
                        <th key={v}>{v}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {row.fields?.map((f) => (
                      <tr key={f.index}>
                        <td>{f.index}</td>
                        <td>{f.name}</td>
                        <td>{f.dtype}</td>
                        <td>{f.shape?.join("×")}</td>
                        <td>{f.representation}</td>
                        <td>{f.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button disabled={!offset} onClick={() => page(offset - 50)}>
                ←
              </button>{" "}
              {offset} / {row.total_fields}{" "}
              <button
                disabled={offset + 50 >= (row.total_fields ?? 0)}
                onClick={() => page(offset + 50)}
              >
                →
              </button>
            </>
          )}
          {row.models && (
            <div className="scroll">
              <b>
                {t("模型", "Models")} · {row.models.length}
              </b>
              <table>
                <tbody>
                  {row.models.map((m, i) => (
                    <tr key={m.version}>
                      <td>{m.version}</td>
                      <td>
                        {m.active_from
                          ? "[" +
                            m.active_from +
                            ", " +
                            (row.models?.[i + 1]?.active_from ?? "∞") +
                            ")"
                          : t("未限定", "Unrestricted")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {row.report &&
            [
              ...row.report.metrics,
              ...row.report.charts,
              ...row.report.tables,
            ].map((b) => <Card key={b.key} block={b} />)}
        </>
      )}
    </details>
  );
}
