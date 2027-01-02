import assert from "node:assert/strict";
import test from "node:test";
import {
  type Entry,
  parseHash,
  selectionHash,
  resolve,
  strategyLabels,
} from "./selection.ts";

const one = { choice_id: "one", pool: "all", ema: 40, top: 5 };
const two = { choice_id: "two", pool: "hs300", ema: 0, top: 20 };
const base: Entry = {
  task_name: "example",
  filters: ["pool", "ema", "top"].map((key) => ({ key, label: key })),
  strategy: "first",
  slot: "1445",

  day: "20240102",
  view: "backtest",
  choices: [one, two],
  task_id: "a",
  published_at: "",
};
const entries: Entry[] = [
  base,
  { ...base, view: "online", choices: [one], task_id: "b" },
];
test("choices are actual tuples, never a cross product", () => {
  const result = resolve([{ ...base, view: "online" }], {
    pool: "hs300",
    top: 5,
  });
  assert.deepEqual(result.fields.top, [20]);
  assert.equal(result.q.ema, 0);
});
test("missing inherited Top N never falls back and missing close stays pending", () => {
  assert.equal(
    resolve(entries, { ...one, view: "online", top: 20 }, true).valid,
    false,
  );
  assert.equal(
    resolve(entries, { view: "comparison" }).tabs.includes("comparison"),
    false,
  );
});
test("offline only with no smoothing", () => {
  const filters = base.filters.filter(({ key }) => key !== "ema");
  const choices = [{ choice_id: "basic", pool: "all", top: 5 }];
  const state = resolve([{ ...base, filters, choices }], {});
  assert.deepEqual(state.tabs, ["backtest"]);
  assert.equal(state.fields.ema, undefined);
});

test("custom and fixed dimensions use only the current view", () => {
  const extra = {
    ...base,
    filters: [{ key: "adjusted", label: "复权" }],
    choices: [{ choice_id: "q", adjusted: false }],
  };
  const state = resolve([{ ...extra, view: "online" }], {});
  assert.deepEqual(state.portfolio, ["adjusted"]);
  assert.equal(state.q.adjusted, false);
  assert.ok(
    resolve([{ ...base, filters: [], choices: [{ choice_id: "only" }] }], {})
      .valid,
  );
});
test("published days and models stay distinct", () => {
  const a = { ...entries[1], model_version: "abc" };
  const b = { ...a, model_version: "def", choices: [two] };
  const state = resolve([a, b], { model_version: "def" });
  assert.equal(state.entry, b);
  assert.deepEqual(state.fields.top, [20]);
  assert.equal(
    resolve(entries, { view: "online", day: "20240103" }, true).entry,
    undefined,
  );
  assert.equal(resolve([], {}).tabs.length, 0);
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

test("two deployments of the same model remain separately selectable", () => {
  const first = { ...entries[1], model_version: "abc" };
  const second = { ...first, choices: [two] };
  const rows = [first, second];
  const { fields, q } = resolve(rows, {});
  assert.equal(fields.publication.length, 2);
  const next = resolve(rows, { ...q, publication: fields.publication[1] });
  assert.equal(next.entry, second);
  assert.equal(
    resolve(rows, parseHash(selectionHash(next.q)).wanted, true).entry,
    second,
  );
  assert.equal(resolve([first], {}).portfolio.includes("publication"), false);
});
