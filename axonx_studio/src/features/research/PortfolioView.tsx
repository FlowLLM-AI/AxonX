import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { Select } from "../../shared/ui/Select";
import { loadPortfolioSignals } from "./api";
import { PortfolioSelector } from "./PortfolioSelector";
import { PortfolioTargets } from "./PortfolioTargets";
import { usePortfolioSelection } from "./portfolio";
import type { ResearchTask } from "./types";

export function PortfolioView({
  meta,
  target,
}: {
  meta: ResearchTask<"portfolio">;
  target?: string;
}) {
  const { t } = useTranslation();
  const [selected, setSelected, unavailable] = usePortfolioSelection(
    meta.output_params.portfolios,
  );
  const [day, setDay] = useState("");
  const plan = meta.output_params.portfolios[Number(selected)];
  const topN = Number(plan?.portfolio_id.top_n);
  const load = useCallback(
    (signal: AbortSignal) => {
      return loadPortfolioSignals(meta, Number(selected), { target, signal });
    },
    [meta, selected, target],
  );
  const { data, error, loading } = useAsyncResource(load);
  const dates = [...new Set(data?.map((row) => row.trade_date) || [])].sort();
  const selectedDate = dates.includes(day) ? day : dates.at(-1) || "";
  const visible = data?.filter((row) => row.trade_date === selectedDate);
  return (
    <section className="viz-card wide portfolio-view">
      <PortfolioSelector
        portfolios={meta.output_params.portfolios}
        value={selected}
        onChange={setSelected}
        unavailable={unavailable}
      />
      <section className="portfolio-targets">
        <header>
          <h3>{t("portfolio.targets")}</h3>
          <Select
            aria-label={t("portfolio.date")}
            value={selectedDate}
            onChange={(event) => setDay(event.target.value)}
          >
            {dates.map((date) => (
              <option key={date} value={date}>
                {date}
              </option>
            ))}
          </Select>
        </header>
        {error ? (
          <div role="alert">{error}</div>
        ) : loading ? (
          <div aria-busy="true">…</div>
        ) : !visible?.length ? (
          <p>{t("portfolio.empty")}</p>
        ) : (
          <PortfolioTargets key={selected} rows={visible || []} topN={topN} />
        )}
      </section>
    </section>
  );
}
