import { isRecord } from "../../shared/lib/values";
import i18n from "../../i18n";
import { useState } from "react";

export function usePortfolioSelection(
  portfolios: { portfolio_id: Record<string, unknown> }[],
) {
  const [token, setToken] = useState<string>(() =>
    portfolios[0] ? valueKey(portfolios[0].portfolio_id) : "",
  );
  if (!token && portfolios[0]) setToken(valueKey(portfolios[0].portfolio_id));
  const index = !token
    ? 0
    : portfolios.findIndex((plan) => valueKey(plan.portfolio_id) === token);
  return [
    String(Math.max(index, 0)),
    (value: string) =>
      setToken(valueKey(portfolios[Number(value)].portfolio_id)),
    index < 0,
  ] as const;
}

export interface SignalRow extends Record<string, unknown> {
  trade_date: string;
  trade_time: string;
  ts_code: string;
  pred: number;
  target_rank: number | null;
  is_portfolio_candidate: boolean;
}

export const signalKey = (row: Record<string, unknown>) =>
  JSON.stringify([row.trade_date, row.trade_time, row.ts_code].map(String));

/** Reconstruct the cross section from source predictions and frozen deltas. */
export function restorePortfolioSignals(
  predictions: Record<string, unknown>[],
  rankings: Record<string, unknown>[],
  scoreColumn: string,
  scores: Record<string, unknown>[] | null = null,
): SignalRow[] {
  const ranks = new Map(
    rankings.map((row) => [signalKey(row), row.target_rank]),
  );
  const values =
    scores && new Map(scores.map((row) => [signalKey(row), row.pred]));
  const rows = predictions
    .map((row) => {
      const pred = values ? values.get(signalKey(row)) : row[scoreColumn];
      if (typeof pred !== "number" || !Number.isFinite(pred))
        throw new Error("Missing final portfolio score");
      const target_rank = ranks.get(signalKey(row)) ?? null;
      return {
        ...row,
        trade_date: String(row.trade_date),
        trade_time: String(row.trade_time),
        ts_code: String(row.ts_code),
        pred,
        target_rank,
        is_portfolio_candidate: target_rank !== null,
      } as SignalRow;
    })
    .sort(
      (a, b) =>
        a.trade_date.localeCompare(b.trade_date) ||
        a.trade_time.localeCompare(b.trade_time) ||
        b.pred - a.pred ||
        a.ts_code.localeCompare(b.ts_code),
    );
  let group = "",
    rank = 0,
    buyable = 0;
  return rows.map((row) => {
    const next = JSON.stringify([row.trade_date, row.trade_time]);
    if (next !== group) {
      group = next;
      rank = buyable = 0;
    }
    return {
      ...row,
      rank: ++rank,
      buyable_rank: row.is_buyable_at_signal ? ++buyable : null,
    };
  });
}

export function valueKey(value: unknown): string {
  return (
    JSON.stringify(value, (_key, item) =>
      isRecord(item)
        ? Object.fromEntries(
            Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
          )
        : item,
    ) ?? "undefined"
  );
}

export function portfolioValueLabel(value: unknown, field?: string): string {
  if (isRecord(value)) {
    if (field === "universe") {
      if (value.kind === "all") return i18n.t("onlineReport.pools.all");
      if (value.kind === "index" && Array.isArray(value.index_codes))
        return value.index_codes
          .map((code) => i18n.t(`onlineReport.pools.${code}`, String(code)))
          .join(" + ");
      if (value.kind === "percentile")
        return i18n.t(`onlineReport.pools.${value.field}`, {
          percent: value.top_percent,
        });
    }
    if (field === "strategy") {
      if (value.kind === "fixed_expiry")
        return i18n.t("portfolio.fixedExpiry", {
          count: Number(value.holding_days),
        });
      if (value.kind === "rank_retention")
        return i18n.t("portfolio.rankRetention", {
          days: value.minimum_holding_days ?? 1,
          buffer: value.rank_buffer ?? 1,
          percent: (
            Number(value.replacement_fraction ?? 1) * 100
          ).toLocaleString(i18n.language, { maximumFractionDigits: 2 }),
        });
    }
    if (field === "score_selection") {
      if (value.method === "seed")
        return `Seed ${(value.seeds as number[])?.join(", ")}`;
      if (["mean", "rank_mean"].includes(String(value.method)))
        return `${i18n.t(`portfolio.${value.method}`)} · ${i18n.t("portfolio.seedCount", { count: (value.seeds as number[])?.length || 0 })}`;
    }
  }
  if (field === "allocation" && value === "equal_slot")
    return i18n.t("portfolio.equalSlot");
  if (field === "trade_time" && /^\d{4}$/.test(String(value)))
    return `${String(value).slice(0, 2)}:${String(value).slice(2)}`;
  if (field === "top_n") return `Top ${value}`;
  if (Array.isArray(value))
    return `[${value.map((item) => portfolioValueLabel(item)).join(", ")}]`;
  if (isRecord(value))
    return (
      Object.entries(value)
        .map(([key, item]) =>
          ["kind", "method"].includes(key)
            ? portfolioValueLabel(item)
            : `${key}: ${portfolioValueLabel(item)}`,
        )
        .join(" · ") || "{}"
    );
  return value === "" ? '""' : String(value);
}

/** Cascade by identity key; each choice resolves to an existing portfolio. */
export function portfolioFields(
  identities: Record<string, unknown>[],
  selected: number,
) {
  const current = identities[selected] || identities[0];
  if (!current) return [];
  const order = [
    "universe",
    "strategy",
    "top_n",
    "score_selection",
    "allocation",
    "trade_time",
  ];
  const keys = [...new Set(identities.flatMap(Object.keys))].sort((a, b) => {
    const position = (key: string) =>
      order.includes(key) ? order.indexOf(key) : order.length;
    return position(a) - position(b) || a.localeCompare(b);
  });
  return keys.map((key, position) => {
    const options = new Map<
      string,
      { value: unknown; index: number; matches: number }
    >();
    identities.forEach((identity, index) => {
      if (
        !keys
          .slice(0, position)
          .every(
            (before) =>
              valueKey(identity[before]) === valueKey(current[before]),
          )
      )
        return;
      const token = valueKey(identity[key]);
      const matches = keys
        .slice(position + 1)
        .filter(
          (after) => valueKey(identity[after]) === valueKey(current[after]),
        ).length;
      if (!options.has(token) || matches > options.get(token)!.matches)
        options.set(token, { value: identity[key], index, matches });
    });
    return { key, value: valueKey(current[key]), options };
  });
}
