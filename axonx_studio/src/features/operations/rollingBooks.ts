import { isRecord } from "../../shared/lib/values";
import { previewWorkspaceFile } from "../../shared/api/workspace";
import type { RequestOptions } from "../../shared/api/client";
import type { Observation } from "./observation";

export type Selection = Observation["default"];
export type Choices = Pick<
  Observation,
  "top_ns" | "ema_percent" | "default"
> & { pools: { id: string; zh: string; en: string }[] };
export type BookIndex = Choices & {
  version: string;
  start: string;
  end: string;
  dates: string[];
  slots: string[];
  count: number;
  groups: {
    group: number;
    use_from: number;
    use_to: number | null;
    seeds: number;
  }[];
};
export interface Summary {
  slot: string;
  pool: string;
  ema: number;
  top: number;
  net: number;
  gross_add: number;
  annual: number;
  turnover: number;
  top_rankic: number | null;
  drawdown: number;
  peak: string | null;
  trough: string | null;
  recovered: string | null;
}
export interface Curve {
  net: number[];
  gross: number[];
}
const base = "operations/rolling-backtest";
function requireData(condition: unknown): asserts condition {
  if (!condition) throw new Error("Incomplete rolling backtest");
}
async function read(path: string, opts: RequestOptions, optional = false) {
  const file = await previewWorkspaceFile(
    { path: base + "/" + path, allow_missing: optional },
    opts,
  );
  if (!file && optional) return null;
  requireData(file?.kind === "json" && !file.truncated && isRecord(file.data));
  return file.data;
}
function unique(list: unknown, pattern: RegExp): list is string[] {
  return (
    Array.isArray(list) &&
    list.length > 0 &&
    list.length === new Set(list).size &&
    list.every((v) => typeof v === "string" && pattern.test(v))
  );
}
export async function latestBooks(opts: RequestOptions) {
  const d = await read("latest.json", opts, true);
  if (!d) return null;
  requireData(
    d.kind === "rolling_books_v1" &&
      typeof d.version === "string" &&
      /^[a-f0-9]{32}$/.test(d.version) &&
      unique(d.slots, /^\d{4}$/) &&
      unique(d.dates, /^\d{8}$/) &&
      d.dates[0] === d.start &&
      d.dates.at(-1) === d.end &&
      Array.isArray(d.pools) &&
      d.pools.every(
        (p) =>
          isRecord(p) && typeof p.zh === "string" && typeof p.en === "string",
      ) &&
      unique(
        d.pools.map((p) => p.id),
        /^[a-zA-Z0-9_-]+$/,
      ) &&
      Array.isArray(d.top_ns) &&
      d.top_ns.every(Number.isInteger) &&
      Array.isArray(d.ema_percent) &&
      d.ema_percent.every(Number.isInteger) &&
      d.count ===
        d.slots.length *
          d.pools.length *
          d.ema_percent.length *
          d.top_ns.length &&
      Array.isArray(d.groups) &&
      d.groups.length &&
      d.groups.every(
        (g) =>
          isRecord(g) &&
          Number.isInteger(g.group) &&
          Number.isInteger(g.use_from) &&
          (g.use_to === null || Number.isInteger(g.use_to)) &&
          Number.isInteger(g.seeds),
      ),
  );
  const initial = d.default;
  requireData(
    isRecord(initial) &&
      d.pools.some((p) => p.id === initial.pool) &&
      d.ema_percent.includes(initial.ema_percent) &&
      d.top_ns.includes(initial.top_n),
  );
  return d as BookIndex;
}
export async function bookSummaries(
  index: BookIndex,
  pool: string,
  ema: number,
  opts: RequestOptions,
) {
  requireData(
    index.pools.some((p) => p.id === pool) && index.ema_percent.includes(ema),
  );
  const d = await read(
    index.version + "/summary/" + pool + "-" + ema + ".json",
    opts,
  );
  requireData(
    d &&
      d.version === index.version &&
      d.pool === pool &&
      d.ema === ema &&
      Array.isArray(d.rows),
  );
  const rows = d.rows;
  requireData(
    rows.length === index.slots.length * index.top_ns.length &&
      rows.every(
        (r) =>
          isRecord(r) &&
          r.pool === pool &&
          r.ema === ema &&
          r.start === index.start &&
          r.end === index.end &&
          typeof r.slot === "string" &&
          index.slots.includes(r.slot) &&
          typeof r.top === "number" &&
          index.top_ns.includes(r.top) &&
          [r.net, r.annual, r.gross_add, r.turnover, r.drawdown].every(
            Number.isFinite,
          ) &&
          (r.top_rankic === null || Number.isFinite(r.top_rankic)) &&
          [r.peak, r.trough, r.recovered].every(
            (v) =>
              v === null || (typeof v === "string" && index.dates.includes(v)),
          ),
      ) &&
      new Set(rows.map((r) => [r.slot, r.top].join("/"))).size === rows.length,
  );
  return rows as Summary[];
}
export async function bookCurves(
  index: BookIndex,
  pool: string,
  ema: number,
  slot: string,
  opts: RequestOptions,
) {
  requireData(
    index.slots.includes(slot) &&
      index.pools.some((p) => p.id === pool) &&
      index.ema_percent.includes(ema),
  );
  const d = await read(
    index.version + "/" + slot + "/" + pool + "-" + ema + ".json",
    opts,
  );
  requireData(
    d &&
      d.version === index.version &&
      d.pool === pool &&
      d.ema === ema &&
      d.slot === slot &&
      isRecord(d.curves),
  );
  const result: Record<number, Curve> = {};
  for (const n of index.top_ns) {
    const item = d.curves[n];
    requireData(
      Array.isArray(item) &&
        item.length === 2 &&
        item.every(
          (x) =>
            Array.isArray(x) &&
            x.length === index.dates.length &&
            x.every(Number.isFinite),
        ),
    );
    result[n] = { net: item[0], gross: item[1] };
  }
  return result;
}
