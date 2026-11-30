import { expect, it } from "vitest";
import { cumulativeRows } from "./model";
import type { DailyRow } from "./types";

it.each([false, true])(
  "starts after leading missing returns, compound=%s",
  (compound) => {
    const rows = [null, 0.1, 0.2, null, 0.3].map((value, index) => ({
      trade_date: `2026010${index + 5}`,
      top5_net_return: value,
      top5_gross_return: value,
      benchmark_index_return: value,
      candidate_count: 0,
      ic: null,
      rank_ic: null,
      top30_holdings: null,
    }));
    const chart = cumulativeRows(
      rows,
      [5],
      [{ key: "index", label: "Index" }],
      compound,
      "start",
    );
    for (const key of ["top5", "benchmark_index"]) {
      expect(chart.map((row) => row[key])).toEqual([
        0,
        null,
        expect.closeTo(0.1),
        expect.closeTo(compound ? 0.32 : 0.3),
        null,
        null,
      ]);
    }
  },
);

it("keeps zero equity after a complete loss and retains the gross return basis", () => {
  const rows: DailyRow[] = [
    { trade_date: "20260105", top5_net_return: -1, top5_gross_return: 0.1 },
    { trade_date: "20260106", top5_net_return: 0.5, top5_gross_return: 0.2 },
  ].map((row) => ({
    ...row,
    candidate_count: 0,
    ic: null,
    rank_ic: null,
    top30_holdings: null,
  }));
  expect(
    cumulativeRows(rows, [5], [], true, "start").map((row) => row.top5),
  ).toEqual([0, -1, -1]);
  const gross = cumulativeRows(rows, [5], [], false, "start");
  expect(gross[2].top5).toBeCloseTo(0.3);
});

it("keeps later cumulative values unknown after a missing return", () => {
  const rows = [0.1, null, 0.2].map((value, index) => ({
    trade_date: `2026010${index + 5}`,
    top5_net_return: value,
    candidate_count: 0,
    ic: null,
    rank_ic: null,
    top30_holdings: null,
  }));
  expect(
    cumulativeRows(rows, [5], [], true, "start").map((row) => row.top5),
  ).toEqual([0, expect.closeTo(0.1), null, null]);
});
