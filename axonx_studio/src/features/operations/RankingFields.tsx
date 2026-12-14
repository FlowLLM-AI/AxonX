import { useTranslation } from "react-i18next";
import { Picker } from "../../shared/ui/Select";
import type { Choices, Selection } from "./rollingBooks";

export function RankingFields({
  view,
  value,
  onChange,
}: {
  view: Choices;
  value: Selection;
  onChange: (s: Selection) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith("zh") ? "zh" : "en";
  return (
    <>
      <label>
        <Picker
          label={t("portfolio.fields.universe")}
          value={value.pool}
          onChange={(pool) => onChange({ ...value, pool })}
          options={view.pools.map((p) => ({ value: p.id, label: p[locale] }))}
        />
      </label>
      <label>
        <Picker
          label={t("shadowReport.ema")}
          value={String(value.ema_percent)}
          onChange={(v) => onChange({ ...value, ema_percent: Number(v) })}
          options={view.ema_percent.map((n) => ({
            value: String(n),
            label: (n / 100).toFixed(2),
          }))}
        />
      </label>
      <label>
        <Picker
          label={t("portfolio.fields.top_n")}
          value={String(value.top_n)}
          onChange={(v) => onChange({ ...value, top_n: Number(v) })}
          options={view.top_ns.map((n) => ({
            value: String(n),
            label: "Top " + n,
          }))}
        />
      </label>
    </>
  );
}
