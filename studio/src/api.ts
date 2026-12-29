import { choiceFor, type Entry, type Query, type Value } from "./selection";

export type Day = {
  trade_date: string;
  net_value: number;
  cash: number;
  count: number;
};
export type Position = {
  ts_code: string;
  market_value?: number;
  value?: number;
  units?: number;
  shares?: number;
};
export type Order = {
  ts_code: string;
  side: string;
  amount?: number;
  notional?: number;
  fee: number;
};
export type Rank = {
  ts_code: string;
  rank: number | null;
  previous_rank?: number;
  rank_confirmed?: number | null;
  pred: number | null;
  score: number | null;
  score_confirmed?: number | null;
  signal_price: number;
  signal_price_confirmed?: number;
  daily_return?: number;
  changes?: number;
  session_amount?: number;
  session_amount_confirmed?: number;
};
export type History = {
  daily: Day[];
  positions: Position[];
  orders: Order[];
  day: string;
};
export type Signal = {
  rows: Rank[];
  summary: {
    model: string;
    received: string;
    replay?: boolean;
    changed_cells?: number;
    changed_columns?: Record<string, number>;
  };
};
type Display = { key: string; label: string; unit?: string };
export type Block = Display &
  (
    | { type: "metric"; value: Value | null }
    | { type: "line"; x: number[]; y: (number | null)[] }
    | {
        type: "table";
        columns: Display[];
        rows: Record<string, Value | null>[];
      }
  );
export type Report = {
  task_id: string;
  parent_task_id?: string;
  task_name: string;
  trigger: "manual" | "scheduled";
  schedule_name?: string;
  stage?: string;
  updated: string;
  status: string;
  error?: string;
  strategy?: string;
  batch?: string;
  slot?: string;
  reports: {
    stage: string;
    summary: Record<string, Value | null>;
    blocks: Block[];
    omitted: number;
  }[];
};

type Operation =
  | "list_task_runs"
  | "list_schedules"
  | "list_studio_options"
  | "get_studio_data";
export async function read<T>(
  job: Operation,
  params: object = {},
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch("/jobs/" + job, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal,
  });
  if (!r.ok) throw Error(String(r.status));
  const result = await r.json();
  if (!result.success) throw Error(job);
  return result.answer;
}

export async function detail(
  entry: Entry,
  q: Query,
  signal: AbortSignal,
  day?: string,
) {
  const choice = choiceFor(entry, q);
  if (!choice) throw Error("Missing choice");
  return read<History | Signal>(
    "get_studio_data",
    {
      view: entry.view,
      version: entry.version,
      choice_id: choice.id,
      day,
    },
    signal,
  );
}
