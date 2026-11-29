// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { PortfolioTargets } from "./PortfolioTargets";

it.each(["zh", "en"])(
  "uses frozen eligibility, ranks and final scores in %s",
  async (language) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    const container = document.createElement("div"),
      root = createRoot(container);
    const rows = [
      {
        ts_code: "A",
        pred: 100,
        pred_seed_0: 100,
        target_rank: 2,
        is_portfolio_candidate: true,
      },
      {
        ts_code: "B",
        pred: 0.125,
        pred_seed_0: 900,
        target_rank: 1,
        is_portfolio_candidate: true,
      },
      {
        ts_code: "C",
        pred: 500,
        target_rank: null,
        is_portfolio_candidate: false,
      },
    ];
    try {
      await act(async () =>
        root.render(<PortfolioTargets rows={rows} topN={1} />),
      );
      expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
      expect(container.querySelector("tbody")?.textContent).toContain("B");
      expect(container.querySelector("tbody")?.textContent).toContain("0.125");
      expect(container.querySelector("tbody")?.textContent).not.toContain(
        "900",
      );
      await act(async () =>
        root.render(<PortfolioTargets rows={rows} topN={5} />),
      );
      expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
      expect(container.querySelector("tbody")?.textContent).toContain("20.00%");
      expect(container.textContent).toContain("60.00%");
      await act(async () =>
        root.render(<PortfolioTargets rows={[]} topN={5} />),
      );
      expect(container.querySelector("tbody")).toBeNull();
      expect(container.textContent).toContain(i18n.t("portfolio.empty"));
    } finally {
      await act(async () => root.unmount());
    }
  },
);

it.each(["en", "zh"])(
  "shows settled stock and pool outcomes without turning missing quotes into zeros in %s",
  async (language) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    const container = document.createElement("div"),
      root = createRoot(container);
    const rows = ["A", "B"].map((ts_code, index) => ({
      ts_code,
      target_rank: index + 1,
      is_portfolio_candidate: true,
      pred: 2 - index,
    }));
    const outcomes = {
      labels: [
        { ts_code: "A", label_return: 0.125, label_status: "valid" },
        { ts_code: "B", label_return: null, label_status: "missing_data" },
      ],
      diagnostics: {
        label_target_date: "20260105",
        selected_count: 2,
        valid_count: 1,
        top_n_return: 0.125,
        pool_return: 0.03,
        ic: null,
        rank_ic: null,
      },
    };
    try {
      await act(async () =>
        root.render(
          <PortfolioTargets rows={rows} topN={2} outcomes={outcomes} />,
        ),
      );
      const body = container.querySelector("tbody")!;
      expect(body.textContent).toContain("12.50%");
      expect(body.textContent).toContain(
        i18n.t("onlineReport.labelStatuses.missing_data"),
      );
      expect(
        body.querySelectorAll("tr")[1].querySelectorAll("td")[5].textContent,
      ).toBe("—");
      expect(container.textContent).toContain("1 / 2");
      expect(container.textContent).toContain("3.00%");
    } finally {
      await act(async () => root.unmount());
    }
  },
);
