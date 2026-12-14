import { it, expect, vi } from "vitest";
import { bookCurves, bookSummaries, latestBooks } from "./rollingBooks";
import { previewWorkspaceFile } from "../../shared/api/workspace";
vi.mock("../../shared/api/workspace", () => ({
  previewWorkspaceFile: vi.fn(),
}));
const index = {
  kind: "rolling_books_v1",
  version: "a".repeat(32),
  slots: ["1000"],
  dates: ["20260105", "20260106"],
  start: "20260105",
  end: "20260106",
  count: 1,
  pools: [{ id: "a", zh: "甲", en: "A" }],
  ema_percent: [40],
  top_ns: [5],
  default: { pool: "a", ema_percent: 40, top_n: 5 },
  groups: [{ group: 2026, use_from: 20260101, use_to: null, seeds: 8 }],
};
const key = { version: index.version, pool: "a", ema: 40, slot: "1000" };
function serve(data: unknown) {
  vi.mocked(previewWorkspaceFile).mockResolvedValueOnce({
    kind: "json",
    data,
  } as Awaited<ReturnType<typeof previewWorkspaceFile>>);
}
it("only selects a complete and safe manifest", async () => {
  serve(index);
  expect(await latestBooks({})).toEqual(index);
  for (const field of [
    { version: ".." },
    { count: 2 },
    { slots: ["bad"] },
    { dates: [] },
    { default: { ...index.default, top_n: 10 } },
  ]) {
    serve({ ...index, ...field });
    await expect(latestBooks({})).rejects.toThrow();
  }
});
it("binds curves to the selected version and session range", async () => {
  const file = {
    ...key,
    curves: {
      5: [
        [0, 0.1],
        [0, 0.11],
      ],
    },
  };
  const load = () => bookCurves(index, "a", 40, "1000", {});
  serve(file);
  expect((await load())[5].net).toEqual([0, 0.1]);
  for (const field of [
    { version: "b".repeat(32) },
    { slot: "0945" },
    { ema: 0 },
    { curves: { 5: [[0], [0]] } },
  ]) {
    serve({ ...file, ...field });
    await expect(load()).rejects.toThrow();
  }
});
it("rejects partial grids and foreign dates", async () => {
  const row = {
    ...key,
    start: index.start,
    end: index.end,
    net: 0,
    annual: 0,
    drawdown: 0,
    turnover: 0,
    gross_add: 0,
    top_rankic: null,
    peak: null,
    trough: null,
    recovered: null,
    top: 5,
  };
  const load = () => bookSummaries(index, "a", 40, {});
  serve({ ...key, rows: [row] });
  expect(await load()).toEqual([row]);
  for (const rows of [
    [],
    [{ ...row, trough: "20270101" }],
    [{ ...row, top: 15 }],
  ]) {
    serve({ ...key, rows });
    await expect(load()).rejects.toThrow();
  }
});
