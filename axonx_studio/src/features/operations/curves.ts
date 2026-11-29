import type { BenchmarkDefinition } from "../research/backtest/types";
import { cumulativeReturns } from "../../shared/lib/returns";

// An unknown return makes all later cumulative values unknown within this range.
export function performanceRows(
  rows: Record<string, unknown>[],
  benchmarks: BenchmarkDefinition[],
) {
  const netReturns = cumulativeReturns(rows.map((row) => row.net_return));
  const benchmarkReturns = new Map(
    benchmarks.map(({ key }) => [
      key,
      cumulativeReturns(rows.map((row) => row[`benchmark_${key}_return`])),
    ]),
  );
  let peak = 1;
  return rows.map((row, index) => {
    const net = netReturns[index] === null ? null : 1 + netReturns[index]!;
    if (net !== null) peak = Math.max(peak, net);
    return {
      ...row,
      ...Object.fromEntries(
        benchmarks.map(({ key }) => {
          return [key, benchmarkReturns.get(key)![index]];
        }),
      ),
      date: String(row.trade_date),
      net: net === null ? null : net - 1,
      drawdown: net === null ? null : net / peak - 1,
    };
  });
}
