import { afterEach, expect, it, vi } from "vitest";
import { taskStatus } from "../../playground/data";
import { axonx } from "../../shared/api/client";
import type { InputSource } from "../../shared/api/contracts";
import { getResearchTask, listResearchTasks } from "./api";

afterEach(() => vi.restoreAllMocks());

it("queries only successful results of the selected category and reuses the wire record", async () => {
  const task = taskStatus("train", "train#sample");
  const invoke = vi.spyOn(axonx, "invoke").mockResolvedValue([task]);
  const controller = new AbortController();
  const result = await listResearchTasks("train", {
    target: "remote",
    signal: controller.signal,
  });
  expect(invoke).toHaveBeenCalledOnce();
  expect(invoke).toHaveBeenCalledWith(
    "list_task_statuses",
    { detail: "summary", task_type: "train", state: "succeeded" },
    { target: "remote", signal: controller.signal },
  );
  expect(result[0]).toBe(task);
});

it("rejects a result cancelled while the request was pending", async () => {
  const controller = new AbortController();
  vi.spyOn(axonx, "invoke").mockImplementation(async () => {
    controller.abort();
    return [];
  });
  await expect(
    listResearchTasks("etl", { signal: controller.signal }),
  ).rejects.toMatchObject({ name: "AbortError" });
});

it("checks selected task identity and category before exposing a research output", async () => {
  const task = taskStatus("train", "train#sample");
  const invoke = vi.spyOn(axonx, "invoke").mockResolvedValue(task);
  expect(
    await getResearchTask("train", task.task_id, { target: "remote" }),
  ).toBe(task);
  expect(invoke).toHaveBeenLastCalledWith(
    "status",
    { task_id: task.task_id },
    { target: "remote", signal: undefined },
  );
  await expect(getResearchTask("predict", task.task_id)).rejects.toThrow(
    "Research task changed",
  );
  await expect(getResearchTask("train", "train#another")).rejects.toThrow(
    "Research task changed",
  );
});

it.each(["run", "artifact"])(
  "rejects a backtest source whose %s changed after publication",
  async (changed) => {
    const task = taskStatus("portfolio", "portfolio#sample");
    const artifact = { path: "rankings.parquet", size: 100, revision: "100:1" };
    task.output_params.artifacts = { rankings: artifact };
    const expected: InputSource = {
      started_at: task.started_at,
      artifacts: { rankings: { ...artifact } },
    };
    if (changed === "run") task.started_at = "2026-01-02T00:00:00Z";
    else artifact.revision = "100:2";
    vi.spyOn(axonx, "invoke").mockResolvedValue(task);
    await expect(
      getResearchTask("portfolio", task.task_id, {}, expected),
    ).rejects.toThrow("Research source changed since publication");
  },
);

it("verifies the published source before projecting a sampled display replica", async () => {
  const task = taskStatus("portfolio", "portfolio#sample");
  const artifact = { path: "rankings.parquet", size: 100, revision: "100:1" };
  task.output_params.artifacts = { rankings: artifact };
  const expected: InputSource = {
    started_at: task.started_at,
    artifacts: { rankings: artifact },
  };
  task.replica = {
    purpose: "display",
    snapshot: null,
    log: null,
    source_revision: "run:1",
    policy_revision: "display:3",
    files: {
      "rankings.parquet": {
        size: 10,
        revision: "100:1:['20260106']",
        sampled: true,
        rows: 1,
        source_rows: 10,
        dates: ["20260106"],
      },
    },
    omitted: {},
    source_log_path: "",
  };
  vi.spyOn(axonx, "invoke").mockResolvedValue(task);
  const result = await getResearchTask("portfolio", task.task_id, {}, expected);
  expect(result.output_params.artifacts.rankings.revision).toBe(
    "100:1:['20260106']",
  );
  expect(task.output_params.artifacts).toEqual({ rankings: artifact });
});
