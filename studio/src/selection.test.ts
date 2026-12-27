import assert from "node:assert/strict";
import test from "node:test";
import {
  type Entry,
  parseHash,
  selectionHash,
  resolve,
  strategyLabels,
} from "./selection.ts";

const one = { id: "one", pool: "all", ema: 40, top: 5 };
const two = { id: "two", pool: "hs300", ema: 0, top: 20 };
const base: Entry = {
  protocol_version: 1,
  filters: ["pool", "ema", "top"].map((key) => ({ key, label: key })),
  strategy: "first",
  slot: "1445",
  batch: "daily",
  day: "20240102",
  view: "backtest",
  choices: [one, two],
  version: "a",
  published_at: "",
};
const entries: Entry[] = [
  base,
  { ...base, view: "online", choices: [one], version: "b" },
];
test("choices are actual tuples, never a cross product", () => {
  const result = resolve(entries, { pool: "hs300", top: 5 });
  assert.deepEqual(result.fields.top, [20]);
  assert.equal(result.q.ema, 0);
});
test("missing inherited Top N never falls back and missing close stays pending", () => {
  assert.equal(
    resolve(entries, { ...one, view: "online", top: 20 }, true).valid,
    false,
  );
  assert.equal(resolve(entries, { view: "comparison" }).entry, undefined);
});
test("offline only with no smoothing", () => {
  const filters = base.filters.filter(({ key }) => key !== "ema");
  const choices = [{ id: "basic", pool: "all", top: 5 }];
  const state = resolve([{ ...base, filters, choices }], {});
  assert.deepEqual(state.tabs, ["backtest"]);
  assert.equal(state.fields.ema, undefined);
});

test("custom and fixed dimensions use only the current view", () => {
  const extra = {
    ...base,
    filters: [{ key: "adjusted", label: "复权" }],
    choices: [{ id: "q", adjusted: false }],
  };
  const state = resolve([extra], {});
  assert.deepEqual(state.portfolio, ["adjusted"]);
  assert.equal(state.q.adjusted, false);
  assert.ok(
    resolve([{ ...base, filters: [], choices: [{ id: "only" }] }], {}).valid,
  );
});
test("only the matching live publication can be compared", () => {
  function comparison(online_version: string) {
    const entry: Entry = {
      ...base,
      view: "comparison",
      version: "c",
      online_version,
    };
    return resolve([...entries, entry], { view: "comparison" }).entry;
  }
  assert.equal(comparison("wrong"), undefined);
  assert.equal(comparison("b")?.version, "c");
  for (const key of ["strategy", "batch", "slot"]) {
    const missing = resolve(entries, { [key]: "missing" }, true);
    assert.equal(missing.valid, false);
    assert.equal(missing.q[key], "missing");
  }
  const missing = resolve(entries, { view: "online", day: "20240103" }, true);
  assert.equal(missing.entry, undefined);
  assert.equal(resolve([{ ...base, protocol_version: 9 }], {}).valid, false);
});

test("shareable filters retain typed values independently of the deployment port", () => {
  const q = {
    ...resolve(entries, {}).q,
    adjusted: false,
    code: "000001",
    ema: 0,
  };
  assert.deepEqual(parseHash(selectionHash(q)).wanted, q);
  const empty = parseHash("").wanted;
  const online = parseHash("#view=online").wanted;
  assert.deepEqual(empty, {});
  assert.equal(resolve(entries, online).q.view, "online");
  assert.equal(resolve([base], online).q.view, "backtest");
  assert.equal(resolve([entries[1]], empty).q.view, "online");
  assert.equal(resolve([], empty).valid, false);
});

test("labels come from publications and never change the selected strategy ID", () => {
  const one = { ...base, strategy_label: "Momentum" };
  const two = { ...one, strategy: "second" };
  assert.equal(strategyLabels([base]).get("first"), "first");
  assert.equal(strategyLabels([one]).get("first"), "Momentum");
  const both = [one, two];
  const labels = strategyLabels(both);
  assert.equal(labels.get("first"), "Momentum (first)");
  assert.equal(labels.get("second"), "Momentum (second)");
  const selected = resolve(both, { strategy: "second" }).entry;
  assert.equal(selected?.strategy, "second");
});
