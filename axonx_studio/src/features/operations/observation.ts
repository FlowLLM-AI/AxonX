import { isRecord } from "../../shared/lib/values";

export interface ObservationKey {
  task: string;
  started: string;
  day: string;
  slot: string;
  model: string;
}

export function observationPath({ day, slot, model }: ObservationKey) {
  if (
    !/^\d{8}$/.test(day) ||
    !/^\d{4}$/.test(slot) ||
    !/^[a-zA-Z0-9_-]+$/.test(model)
  )
    return null;
  return `operations/online-observations/${day}/${slot}/${model}.json`;
}

interface Label {
  zh: string;
  en: string;
}
interface RankedPool extends Label {
  id: string;
  rankings: Record<string, [number, number][]>;
}
interface Stock {
  ts_code: string;
  name: string | null;
  pred: number;
  signal_price: number;
  daily_return: number | null;
  same_time_return: number | null;
}
export interface Observation {
  title: Label;
  previous: string;
  rows: number;
  eligible: number;
  pools: RankedPool[];
  stocks: Stock[];
  ema_percent: number[];
  top_ns: number[];
  default: { pool: string; ema_percent: number; top_n: number };
}

function label(value: unknown): value is Label {
  return (
    isRecord(value) &&
    typeof value.zh === "string" &&
    typeof value.en === "string"
  );
}
function choices(
  values: unknown,
  min: number,
  max: number,
): values is number[] {
  return (
    Array.isArray(values) &&
    values.length > 0 &&
    values.length === new Set(values).size &&
    values.every((x) => Number.isInteger(x) && x >= min && x <= max)
  );
}
function validStock(row: unknown): row is Stock {
  return (
    isRecord(row) &&
    typeof row.ts_code === "string" &&
    (row.name === null || typeof row.name === "string") &&
    Number.isFinite(row.pred) &&
    Number.isFinite(row.signal_price) &&
    [row.daily_return, row.same_time_return].every(
      (x) => x === null || Number.isFinite(x),
    )
  );
}

// A re-run of the same task may have the same ID, date and model but different inputs.
export function parseObservation(
  data: unknown,
  key: ObservationKey,
): Observation | null {
  if (
    !isRecord(data) ||
    data.kind !== "stock_shadow_v1" ||
    data.task_id !== key.task ||
    typeof data.started_at !== "string" ||
    Date.parse(data.started_at) !== Date.parse(key.started) ||
    data.day !== key.day ||
    data.slot !== key.slot ||
    data.model !== key.model
  )
    return null;
  const {
    title,
    previous,
    rows,
    eligible,
    pools,
    stocks,
    ema_percent,
    top_ns,
    default: initial,
  } = data;
  if (
    !label(title) ||
    typeof previous !== "string" ||
    !/^\d{8}$/.test(previous) ||
    previous >= key.day ||
    typeof rows !== "number" ||
    typeof eligible !== "number" ||
    !Number.isInteger(rows) ||
    !Number.isInteger(eligible) ||
    !Array.isArray(stocks) ||
    !stocks.every(validStock) ||
    !(rows >= eligible && eligible >= stocks.length) ||
    new Set(stocks.map((s) => s.ts_code)).size !== stocks.length ||
    !choices(ema_percent, 0, 100) ||
    !choices(top_ns, 1, 10000) ||
    !Array.isArray(pools) ||
    !pools.length ||
    !isRecord(initial)
  )
    return null;
  const checked: RankedPool[] = [];
  const max = Math.max(...top_ns);
  for (const pool of pools) {
    if (
      !isRecord(pool) ||
      typeof pool.id !== "string" ||
      !label(pool) ||
      !isRecord(pool.rankings) ||
      checked.some((p) => p.id === pool.id)
    )
      return null;
    const rankings: RankedPool["rankings"] = {};
    for (const w of ema_percent) {
      const board = pool.rankings[w];
      if (
        !Array.isArray(board) ||
        board.length > max ||
        !board.every(
          (r) =>
            Array.isArray(r) &&
            r.length === 2 &&
            Number.isInteger(r[0]) &&
            r[0] >= 0 &&
            r[0] < stocks.length &&
            Number.isFinite(r[1]),
        ) ||
        new Set(board.map((r) => r[0])).size !== board.length
      )
        return null;
      rankings[w] = board;
    }
    checked.push({ id: pool.id, zh: pool.zh, en: pool.en, rankings });
  }
  const { pool, ema_percent: ema, top_n } = initial;
  if (
    typeof pool !== "string" ||
    !checked.some((p) => p.id === pool) ||
    typeof ema !== "number" ||
    !ema_percent.includes(ema) ||
    typeof top_n !== "number" ||
    !top_ns.includes(top_n)
  )
    return null;
  return {
    title,
    previous,
    rows,
    eligible,
    pools: checked,
    stocks,
    ema_percent,
    top_ns,
    default: { pool, ema_percent: ema, top_n },
  };
}
