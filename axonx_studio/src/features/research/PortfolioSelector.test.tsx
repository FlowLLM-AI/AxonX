// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { PortfolioSelector } from "./PortfolioSelector";
import { usePortfolioSelection, valueKey } from "./portfolio";

const identities: Record<string, unknown>[] = [
  {
    universe: { kind: "all" },
    strategy: { kind: "fixed_expiry", holding_days: 1 },
    top_n: 5,
  },
  {
    universe: { kind: "all" },
    strategy: { holding_days: 1, kind: "fixed_expiry" },
    top_n: 10,
  },
  {
    universe: { kind: "index", index_codes: ["hs300"] },
    strategy: { kind: "fixed_expiry", holding_days: 1 },
    top_n: 10,
  },
  {
    universe: { kind: "index", index_codes: ["hs300"] },
    strategy: { kind: "fixed_expiry", holding_days: 1 },
    top_n: 20,
  },
  {
    universe: { kind: "index", index_codes: ["hs300"] },
    strategy: { kind: "rank_retention", minimum_holding_days: 3 },
    top_n: 20,
    rebalance: null,
  },
  {
    universe: { kind: "index", index_codes: ["hs300"] },
    strategy: { kind: "rank_retention", minimum_holding_days: 3 },
    top_n: 20,
    rebalance: 0,
  },
];

function Selection() {
  const [selected, setSelected] = useState("0");
  return (
    <>
      <PortfolioSelector
        portfolios={identities.map((portfolio_id) => ({ portfolio_id }))}
        value={selected}
        onChange={setSelected}
      />
      <output>{selected}</output>
    </>
  );
}

it("retains the full score-selection definition behind the concise summary", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div"),
    root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <PortfolioSelector
          portfolios={[
            {
              portfolio_id: {
                ...identities[0],
                score_selection: { method: "mean", seeds: [0, 42] },
              },
            },
          ]}
          value="0"
          onChange={vi.fn()}
        />,
      ),
    );
    expect(
      container.querySelector(".portfolio-definition")?.textContent,
    ).toContain("[0, 42]");
    expect(
      container.querySelector(".portfolio-definition summary")?.textContent,
    ).toBe(i18n.t("portfolio.definition"));
    expect(container.querySelectorAll("select")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
  }
});

it.each(["en", "zh"])(
  "shows fixed execution rules as readable summaries in %s",
  async (language) => {
    await i18n.changeLanguage(language);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div"),
      root = createRoot(container);
    try {
      await act(async () =>
        root.render(
          <PortfolioSelector
            portfolios={identities.slice(0, 4).map((portfolio_id) => ({
              portfolio_id: {
                ...portfolio_id,
                allocation: "equal_slot",
                trade_time: "1500",
              },
            }))}
            value="0"
            onChange={vi.fn()}
          />,
        ),
      );
      const summary = container.querySelector(".portfolio-facts")!;
      expect(summary.textContent).toContain(
        i18n.t("portfolio.fixedExpiry", { count: 1 }),
      );
      expect(summary.textContent).toContain(i18n.t("portfolio.equalSlot"));
      expect(summary.textContent).toContain("15:00");
      expect(container.textContent).not.toMatch(
        /fixed_expiry|holding_days|equal_slot/,
      );
      expect(
        container.querySelector('[role="combobox"] .select-label')?.textContent,
      ).toBe(i18n.t("portfolio.fields.universe"));
    } finally {
      await act(async () => root.unmount());
    }
  },
);

it("retains the complete identity when result order changes and reports missing selections", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const plans = identities
    .slice(0, 3)
    .map((portfolio_id) => ({ portfolio_id }));
  function Stable({ values }: { values: typeof plans }) {
    const [value, onChange, unavailable] = usePortfolioSelection(values);
    return (
      <>
        <PortfolioSelector
          portfolios={values}
          value={value}
          onChange={onChange}
          unavailable={unavailable}
        />
        <output>{valueKey(values[Number(value)]?.portfolio_id)}</output>
      </>
    );
  }
  const container = document.createElement("div"),
    root = createRoot(container);
  try {
    await act(async () => root.render(<Stable values={[]} />));
    await act(async () => root.render(<Stable values={plans} />));
    const initial = container.querySelector("output")!.textContent;
    await act(async () =>
      root.render(<Stable values={[...plans].reverse()} />),
    );
    expect(container.querySelector("output")!.textContent).toBe(initial);
    await act(async () => root.render(<Stable values={plans} />));
    const select = container.querySelector<HTMLSelectElement>(
      'select[data-portfolio-field="universe"]',
    )!;
    await act(async () => {
      select.value = valueKey(identities[2].universe);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const token = container.querySelector("output")!.textContent;
    await act(async () =>
      root.render(<Stable values={[...plans].reverse()} />),
    );
    expect(container.querySelector("output")!.textContent).toBe(token);
    await act(async () => root.render(<Stable values={plans.slice(0, 2)} />));
    expect(container.textContent).toContain(i18n.t("portfolio.unavailable"));
  } finally {
    await act(async () => root.unmount());
  }
});

it.each(["en", "zh"])(
  "distinguishes rank-retention policies by their execution parameters in %s",
  async (language) => {
    await i18n.changeLanguage(language);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div"),
      root = createRoot(container);
    try {
      await act(async () =>
        root.render(
          <PortfolioSelector
            portfolios={[1, 3].map((days) => ({
              portfolio_id: {
                ...identities[0],
                strategy: {
                  kind: "rank_retention",
                  minimum_holding_days: days,
                  rank_buffer: days,
                  replacement_fraction: 1 / days,
                },
              },
            }))}
            value="0"
            onChange={vi.fn()}
          />,
        ),
      );
      const labels = [
        ...container.querySelectorAll(
          'select[data-portfolio-field="strategy"] option',
        ),
      ].map((option) => option.textContent);
      expect(labels).toHaveLength(2);
      expect(labels[0]).not.toBe(labels[1]);
      expect(labels[0]).toContain("100%");
      expect(labels[1]).toContain("33.33%");
    } finally {
      await act(async () => root.unmount());
    }
  },
);

it.each(["en", "zh"])(
  "cascades sparse identity dimensions and preserves compatible values in %s",
  async (language) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    const container = document.createElement("div");
    const root = createRoot(container);
    const field = (key: string) =>
      container.querySelector<HTMLSelectElement>(
        `select[data-portfolio-field="${key}"]`,
      )!;
    const choose = async (key: string, text: string) => {
      const select = field(key);
      const option = [...select.options].find((option) =>
        option.textContent!.includes(text),
      )!;
      await act(async () => {
        select.value = option.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    try {
      await act(async () => root.render(<Selection />));
      expect(container.querySelectorAll("select")).toHaveLength(2);
      expect(field("strategy")).toBeNull();
      expect(container.textContent).toContain(
        i18n.t("portfolio.fixedExpiry", { count: 1 }),
      );
      await choose("top_n", "10");
      expect(container.querySelector("output")!.textContent).toBe("1");
      await choose("universe", i18n.t("onlineReport.pools.hs300"));
      expect(container.querySelector("output")!.textContent).toBe("2");
      expect(field("top_n").value).toBe("10");
      expect(
        [...field("top_n").options].map((option) => option.textContent),
      ).toEqual(["Top 10", "Top 20"]);

      await choose(
        "strategy",
        i18n.t("portfolio.rankRetention", { days: 3, buffer: 1, percent: 100 }),
      );
      expect(container.querySelector("output")!.textContent).toBe("4");
      expect(field("top_n")).toBeNull();
      expect(field("rebalance").value).toBe("null");
      expect(
        [...field("rebalance").options].map((option) => option.textContent),
      ).toEqual(["null", "0"]);
      await choose("rebalance", "0");
      expect(container.querySelector("output")!.textContent).toBe("5");
      await choose("universe", i18n.t("onlineReport.pools.all"));
      expect(["0", "1"]).toContain(
        container.querySelector("output")!.textContent,
      );
      expect(field("rebalance")).toBeNull();
    } finally {
      await act(async () => root.unmount());
    }
  },
);
