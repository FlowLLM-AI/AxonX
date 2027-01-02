export type View = "backtest" | "online" | "comparison";
export type Value = string | number | boolean;
export type Filter = {
  key: string;
  label: string;
  unit?: string;
  labels?: Record<string, string>;
};
export type Choice = { choice_id: string } & Record<string, Value>;
export type Context = { strategy: string; slot: string };
export type Entry = Context & {
  task_name: string;
  strategy_label?: string;
  task_id: string;
  view: View;
  day: string;
  filters: Filter[];
  choices: Choice[];
  model_version?: string;

  published_at: string;
};
export type Query = Context & { view: View; day: string; top: number } & Record<
    string,
    Value
  >;

export const shared = ["strategy", "slot"] as const;
export const views: View[] = ["backtest", "online", "comparison"];

export function choiceFor(entry: Entry, q: Query) {
  return entry.choices.find((row) =>
    entry.filters.every(({ key }) => row[key] === q[key]),
  );
}

function distinct<T>(values: T[]) {
  return [...new Set(values)];
}

export function resolve(
  entries: Entry[],
  wanted: Partial<Query>,
  keep = false,
) {
  let scope = entries;
  const q = { ...wanted } as Query;
  const fields: Record<string, Value[]> = Object.create(null);
  for (const k of shared) {
    const values = distinct(scope.map((row) => row[k]));
    fields[k] = values;
    if (!values.includes(q[k]) && (!keep || q[k] === undefined)) {
      const preferred = scope.find((row) => row.view === wanted.view);
      q[k] = preferred?.[k] ?? values[0];
    }
    scope = scope.filter((row) => row[k] === q[k]);
  }
  const tabs = views.filter((v) => scope.some((r) => r.view === v));
  if (!tabs.includes(q.view)) q.view = tabs[0];
  const versions = scope.filter((r) => r.view === q.view);
  const days = distinct(versions.map((r) => r.day))
    .sort()
    .reverse();
  fields.day = days;
  if (!days.includes(q.day) && (!keep || !q.day)) q.day = days[0];
  const candidates = versions.filter((r) => r.day === q.day);
  const models = distinct(
    candidates.flatMap((r) => (r.model_version ? [r.model_version] : [])),
  );
  fields.model_version = models;
  if (
    !models.includes(String(q.model_version)) &&
    (!keep || !q.model_version)
  ) {
    if (models.length) q.model_version = models[0];
    else delete q.model_version;
  }
  const matching = candidates.filter(
    (r) => !r.model_version || r.model_version === q.model_version,
  );
  const selectors = [];
  if (q.view !== "backtest" && models.length > 1)
    selectors.push("model_version");
  let entry = q.view === "backtest" ? versions[0] : matching[0];
  if (q.view !== "backtest" && matching.length > 1) {
    const ids = matching.map((row) =>
      [row.task_name, row.task_id, row.choices[0].choice_id].join("/"),
    );
    fields.publication = ids;
    selectors.push("publication");
    if (!ids.includes(String(q.publication)) && (!keep || !q.publication))
      q.publication = ids[0];
    entry = matching[ids.indexOf(String(q.publication))];
  } else {
    delete q.publication;
  }
  let choices = entry?.choices ?? [];
  const portfolio =
    q.view === "backtest" ? [] : (entry?.filters.map((f) => f.key) ?? []);
  for (const k of portfolio) {
    const values = distinct(choices.map((row) => row[k]));
    fields[k] = values;
    if (
      values.length &&
      !values.includes(q[k]) &&
      (!keep || q[k] === undefined)
    )
      q[k] = values[0];
    choices = choices.filter((row) => row[k] === q[k]);
  }
  return {
    q,
    tabs,
    fields,
    entry,
    portfolio: [...selectors, ...portfolio],
    valid: q.view === "backtest" ? !!entry : choices.length === 1,
    latest: versions
      .map((r) => r.day)
      .sort()
      .at(-1),
  };
}

const contextKeys = new Set<string>([...shared, "day", "view"]);
export function selectionHash(q: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (value !== undefined && key !== "choice_id")
      params.set(
        key,
        contextKeys.has(key) ? String(value) : JSON.stringify(value),
      );
  }
  return "#" + params;
}

export function strategyLabels(entries: Entry[]) {
  const labels = new Map<string, string>();
  for (const { strategy, strategy_label } of entries) {
    if (!labels.has(strategy)) labels.set(strategy, strategy_label || strategy);
  }
  const seen = new Set<string>();
  const collisions = new Set<string>();
  for (const label of labels.values()) {
    if (seen.has(label)) collisions.add(label);
    seen.add(label);
  }
  for (const [id, label] of labels) {
    if (collisions.has(label)) labels.set(id, label + " (" + id + ")");
  }
  return labels;
}

export function parseHash(hash: string) {
  const wanted: Partial<Query> = {};
  for (const [key, raw] of new URLSearchParams(hash.slice(1))) {
    if (
      !/^[a-zA-Z0-9_-]{1,96}$/.test(key) ||
      ["choice_id", "__proto__", "prototype", "constructor"].includes(key)
    )
      continue;
    if (contextKeys.has(key)) {
      if (key === "day" && !/^\d{8}$/.test(raw)) continue;
      wanted[key] = raw;
    } else {
      try {
        const value = JSON.parse(raw);
        if (
          typeof value === "string" ||
          typeof value === "boolean" ||
          Number.isFinite(value)
        )
          wanted[key] = value;
      } catch {
        wanted[key] = raw;
      }
    }
  }
  return { wanted, keep: hash.length > 1 };
}
