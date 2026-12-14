import { expect, it } from "vitest";
import { observationPath, parseObservation } from "./observation";
const key = {
  task: "online#example#session",
  started: "2026-06-02T01:00:00.000Z",
  day: "20260602",
  slot: "0945",
  model: "sample-0945",
};
const label = { en: "Example", zh: "示例" };
const sample = {
  kind: "stock_shadow_v1",
  task_id: key.task,
  started_at: "2026-06-02T01:00:00+00:00",
  day: key.day,
  slot: key.slot,
  model: key.model,
  title: label,
  previous: "20260601",
  rows: 5,
  eligible: 4,
  default: { pool: "sample", ema_percent: 40, top_n: 20 },
  ema_percent: [0, 40],
  top_ns: [5, 20],
  pools: [{ ...label, id: "sample", rankings: { 0: [], 40: [[0, 0.5]] } }],
  stocks: [
    {
      ts_code: "A",
      name: null,
      pred: 0.3,
      signal_price: 10,
      daily_return: 0,
      same_time_return: null,
    },
  ],
};
it("reads a complete matching shadow report without rescaling or reordering scores", () => {
  const v = parseObservation(sample, key);
  expect(v?.default).toEqual(sample.default);
  expect(v?.pools[0].rankings[40]).toEqual([[0, 0.5]]);
  expect(v?.pools[0].rankings[0]).toEqual([]);
  expect(v?.stocks[0].same_time_return).toBeNull();
  expect(observationPath(key)).toBe(
    "operations/online-observations/20260602/0945/sample-0945.json",
  );
});
it("never displays rankings from another run, day, model or signal", () => {
  for (const field of ["task", "started", "day", "slot", "model"]) {
    expect(
      parseObservation(sample, { ...key, [field]: "different" }),
    ).toBeNull();
  }
  expect(observationPath({ ...key, model: "../other" })).toBeNull();
});
it("rejects incomplete grids, invalid references and duplicate ranks", () => {
  for (const rankings of [
    { 0: [] },
    { 0: [], 40: [[3, 0.5]] },
    {
      0: [],
      40: [
        [0, 1],
        [0, 0.9],
      ],
    },
  ]) {
    expect(
      parseObservation(
        { ...sample, pools: [{ ...sample.pools[0], rankings }] },
        key,
      ),
    ).toBeNull();
  }
  expect(parseObservation({ ...sample, top_ns: [5, 10] }, key)).toBeNull();
});
