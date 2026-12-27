import type { Report, Block } from "./api";
import type { Translate } from "./format";

function display(v: unknown, unit = "") {
  if (v == null) return "—";
  return (
    (typeof v === "number" ? v.toLocaleString(undefined, { maximumSignificantDigits: 7 }) : String(v)) + unit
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
    const label = /\p{Script=Han}/u.test(b.label) ? b.key.replaceAll("_", " ") : b.label;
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
    const path = points.map((p, i) => (p ? (points[i - 1] ? "L" : "M") + p.join(",") : "")).join(" ");
    return (
      <div className="measure">
        <span>{b.label}</span>
        <strong>{display(b.y.at(-1), b.unit)}</strong>
        <svg viewBox="0 0 260 64" role="img" lang="en" aria-label={label}>
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          {points.map(
            (p, i) =>
              p && (
                <circle
                  key={i}
                  cx={p[0]}
                  cy={p[1]}
                  r={points.length < 50 || (!points[i - 1] && !points[i + 1]) ? 2.5 : 0.6}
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

export function ReportBlocks({ report, t }: { report: Report; t: Translate }) {
  const labels: Record<string, string> = {
    feature_count: t("特征数", "Features"),
    active_from: t("生效日", "Active from"),
    seed_count: t("种子数", "Seeds"),
    model_version: t("模型版本", "Model version"),
    rows: t("行数", "Rows"),
  };
  return (
    <div className="stages">
      {report.reports.map((p, i) => (
        <div className="stage" key={i}>
          <b>{p.stage}</b>
          {Object.entries(p.summary).map(([key, value]) => (
            <span key={key}>
              {labels[key] ?? key} <strong>{key === "active_from" ? String(value) : display(value)}</strong>
            </span>
          ))}
          {p.omitted > 0 && (
            <small>
              {t("已省略不支持的图表", "Omitted unsupported blocks")} · {p.omitted}
            </small>
          )}
          {p.blocks.length > 0 && (
            <div className="blocks">
              {p.blocks.map((block) => (
                <Card key={block.key} block={block} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
