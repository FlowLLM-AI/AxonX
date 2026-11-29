// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { PortfolioLedger } from "./PortfolioLedger";

it.each(["zh", "en"])(
  "displays published execution weights and only the selected day's ledger in %s",
  async (language) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    const container = document.createElement("div"),
      root = createRoot(container);
    const tables = {
      positions: [
        {
          trade_date: "20260105",
          ts_code: "HELD",
          weight: 0.137,
          exit_delayed: true,
        },
        { trade_date: "20260106", ts_code: "OTHER", weight: 0.1 },
      ],
      orders: [
        {
          trade_date: "20260105",
          ts_code: "SELL",
          side: "sell",
          status: "unfilled",
          reason: "not_sellable",
        },
      ],
      trades: [
        {
          entry_date: "20260101",
          exit_date: "20260105",
          ts_code: "CLOSED",
          realized_return: 0.05,
        },
        { exit_date: "20260106", ts_code: "FUTURE" },
      ],
    };
    try {
      await act(async () =>
        root.render(<PortfolioLedger tables={tables} date="20260105" />),
      );
      expect(container.textContent).toContain("13.70%");
      expect(container.textContent).toContain(
        i18n.t("onlineReport.values.not_sellable"),
      );
      expect(container.textContent).toContain("CLOSED");
      expect(container.textContent).not.toContain("OTHER");
      expect(container.textContent).not.toContain("FUTURE");
    } finally {
      await act(async () => root.unmount());
    }
  },
);
