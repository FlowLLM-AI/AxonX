// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { seed } from "../../playground/fixtures";
import type { TaskMetadata } from "../../shared/api/contracts";
import { RefreshVisible } from "../../shared/hooks/useRefresh";
import { TaskLogPanel } from "./TaskLogPanel";
import { readTaskLog } from "./api";

vi.mock("./api", () => ({ readTaskLog: vi.fn() }));
let root: Root;
let container: HTMLDivElement;
let task: TaskMetadata;
let source: string;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  source = "A".repeat(464) + "B".repeat(65_536);
  task = structuredClone(seed().tasks.get("online#playground_online#demo")!);
  vi.mocked(readTaskLog).mockImplementation(
    async ({ offset = -1, limit = 65536 }) => {
      const start = offset < 0 ? Math.max(0, source.length - limit) : offset;
      const next = Math.min(source.length, start + limit);
      return {
        content: source.slice(start, next),
        start_offset: start,
        next_offset: next,
        file_size: source.length,
        has_more_before: start > 0,
        has_more_after: next < source.length,
        reset: false,
      };
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const render = async (visible = true) =>
  act(async () =>
    root.render(
      <RefreshVisible value={visible}>
        <TaskLogPanel task={task} target="selected:1024" />
      </RefreshVisible>,
    ),
  );
it("loads the exact preceding byte range without overlapping the existing log", async () => {
  await render();
  expect(container.querySelector("pre")?.textContent).toBe("B".repeat(65_536));
  await act(async () =>
    container.querySelector<HTMLButtonElement>(".load-earlier")!.click(),
  );
  expect(container.querySelector("pre")?.textContent).toBe(source);
  expect(vi.mocked(readTaskLog).mock.calls[1]).toEqual([
    {
      task_id: task.task_id,
      offset: 0,
      limit: 464,
      started_at: task.started_at,
    },
    { target: "selected:1024", signal: expect.any(AbortSignal) },
  ]);
  expect(
    vi
      .mocked(readTaskLog)
      .mock.calls.every((call) => call[0].started_at === task.started_at),
  ).toBe(true);
});

it("cancels a manual history read when hidden and resumes the tail on return", async () => {
  await render();
  vi.mocked(readTaskLog).mockImplementationOnce(() => new Promise(() => {}));
  const earlier = container.querySelector<HTMLButtonElement>(".load-earlier")!;
  await act(async () => earlier.click());
  const signal = vi.mocked(readTaskLog).mock.lastCall?.[1]?.signal;
  expect(earlier.disabled).toBe(true);

  await render(false);
  expect(signal?.aborted).toBe(true);

  source += "LATEST";
  await render();
  expect(container.querySelector("pre")?.textContent).toBe(
    "B".repeat(65_536) + "LATEST",
  );
  expect(earlier.disabled).toBe(false);
});

it("drains all remaining pages when the task finishes", async () => {
  source = "initial\n";
  task.state = "running";
  await render();
  source += "C".repeat(180_000) + "FINAL-LINE";
  task = { ...task, state: "succeeded" };
  await render();
  expect(container.querySelector("pre")?.textContent).toBe(source);
  expect(vi.mocked(readTaskLog).mock.calls.length).toBeGreaterThan(2);
});

it("resets the buffer and byte offset when the same Task restarts", async () => {
  source = "previous execution";
  await render();
  const previousRequest = vi.mocked(readTaskLog).mock.calls[0];
  source = "new execution with a longer log";
  task = { ...task, started_at: "2026-10-26T10:00:00Z" };
  await render();
  expect(container.querySelector("pre")?.textContent).toBe(source);
  expect(previousRequest[1]?.signal?.aborted).toBe(true);
  expect(vi.mocked(readTaskLog).mock.lastCall?.[0].offset).toBe(-1);
  expect(vi.mocked(readTaskLog).mock.lastCall?.[0].started_at).toBe(
    task.started_at,
  );
});
it("retains a bounded tail and disables invalid history offsets after trimming", async () => {
  source = "initial\n";
  task.state = "running";
  await render();
  source += "D".repeat(700_000) + "FINAL-LINE";
  task = { ...task, state: "succeeded" };
  await render();
  expect(
    container.querySelector("pre")?.textContent?.endsWith("FINAL-LINE"),
  ).toBe(true);
  expect(
    container.querySelector("pre")!.textContent!.length,
  ).toBeLessThanOrEqual(524288);
});
it("shows the error without mixing logs when the server rejects a task restart", async () => {
  vi.mocked(readTaskLog).mockRejectedValue(new Error("Task restarted"));
  await render();
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    "Task restarted",
  );
  expect(container.querySelector("pre")?.textContent).toBe(
    i18n.t("taskDetail.logEmpty"),
  );
});

it("follows a completed replica every 5 seconds using its replicated log", async () => {
  vi.useFakeTimers();
  Object.defineProperty(document, "hidden", {
    value: false,
    configurable: true,
  });
  task.log_path = "";
  task.state = "succeeded";
  task.replica = {
    purpose: "display",
    snapshot: null,
    source_revision: "a".repeat(64),
    policy_revision: "b".repeat(64),
    files: {},
    omitted: {},
    source_log_path: "",
    log: { path: "display/log.log", start: 0, end: source.length },
  };
  try {
    await render();
    const calls = vi.mocked(readTaskLog).mock.calls.length;
    source += "FINAL-SYNC";
    await act(async () => vi.advanceTimersByTimeAsync(4_999));
    expect(vi.mocked(readTaskLog).mock.calls.length).toBe(calls);
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(container.querySelector("pre")?.textContent).toContain("FINAL-SYNC");
  } finally {
    vi.useRealTimers();
  }
});
