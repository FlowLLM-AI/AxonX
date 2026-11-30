// @vitest-environment jsdom
import { init } from "echarts/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BacktestChart } from "./BacktestChart";

vi.mock("echarts/core", () => ({ init: vi.fn(), use: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

it("shows missing ECharts values as unavailable while preserving real zero and returns", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const setOption = vi.fn();
  vi.mocked(init).mockReturnValue({
    setOption,
    off: vi.fn(),
    on: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  } as unknown as ReturnType<typeof init>);
  const root = createRoot(document.createElement("div"));
  await act(async () =>
    root.render(
      <BacktestChart
        rows={[{ date: "20260923", index: null }]}
        series={[{ key: "index", label: "Index" }]}
        percent
      />,
    ),
  );
  const options = setOption.mock.calls[0][0];
  for (const formatter of [
    options.tooltip.valueFormatter,
    options.series[0].tooltip.valueFormatter,
  ]) {
    for (const value of [null, undefined, "", "-", NaN, Infinity])
      expect(formatter(value)).toBe("—");
    expect(formatter(0)).toBe("0.0%");
    expect(formatter(-0.005617)).toBe("-0.6%");
  }
  expect(options.series[0].data).toEqual([null]);
  await act(async () => root.unmount());
});
