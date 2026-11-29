import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Select } from "../../shared/ui/Select";
import { portfolioFields, portfolioValueLabel, valueKey } from "./portfolio";

export function PortfolioSelector({
  portfolios,
  value,
  onChange,
  label,
  unavailable = false,
}: {
  portfolios: { portfolio_id: Record<string, unknown> }[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  unavailable?: boolean;
}) {
  const { t } = useTranslation();
  const title = label || t("backtest.portfolio");
  const [adjusted, setAdjusted] = useState(false);
  const fields = portfolioFields(
    portfolios.map((item) => item.portfolio_id),
    Number(value),
  );
  return (
    <fieldset className="portfolio-selector">
      <legend>{title}</legend>
      <div className="portfolio-fields">
        {fields
          .filter((field) => field.options.size > 1)
          .map((field) => (
            <label key={field.key}>
              <Select
                label={t(`portfolio.fields.${field.key}`, field.key)}
                aria-label={`${title} · ${t(`portfolio.fields.${field.key}`, field.key)}`}
                data-portfolio-field={field.key}
                value={field.value}
                onChange={(event) => {
                  const index = field.options.get(event.target.value)!.index;
                  const before = portfolios[Number(value)]?.portfolio_id || {};
                  const after = portfolios[index].portfolio_id;
                  setAdjusted(
                    Object.keys(after).filter(
                      (key) => valueKey(before[key]) !== valueKey(after[key]),
                    ).length > 1,
                  );
                  onChange(String(index));
                }}
              >
                {[...field.options].map(([token, option]) => (
                  <option key={token} value={token}>
                    {option.value === undefined
                      ? t("portfolio.unspecified")
                      : portfolioValueLabel(option.value, field.key)}
                  </option>
                ))}
              </Select>
            </label>
          ))}
      </div>
      <dl className="portfolio-facts">
        {fields
          .filter((field) => field.options.size === 1)
          .map((field) => {
            const option = [...field.options.values()][0];
            return (
              <div key={field.key}>
                <dt>{t(`portfolio.fields.${field.key}`, field.key)}</dt>
                <dd>
                  {option.value === undefined
                    ? t("portfolio.unspecified")
                    : portfolioValueLabel(option.value, field.key)}
                </dd>
              </div>
            );
          })}
      </dl>
      {adjusted && <p role="status">{t("portfolio.adjusted")}</p>}
      {unavailable && <p role="status">{t("portfolio.unavailable")}</p>}
      <details className="portfolio-definition">
        <summary>{t("portfolio.definition")}</summary>
        <dl>
          {Object.entries(portfolios[Number(value)]?.portfolio_id || {}).map(
            ([key, item]) => (
              <div key={key}>
                <dt>{t(`portfolio.fields.${key}`, key)}</dt>
                <dd>
                  {portfolioValueLabel(item, key)}
                  {key === "score_selection" &&
                  item &&
                  typeof item === "object" &&
                  "seeds" in item &&
                  Array.isArray(item.seeds)
                    ? ` · [${item.seeds.join(", ")}]`
                    : null}
                </dd>
              </div>
            ),
          )}
        </dl>
      </details>
    </fieldset>
  );
}
