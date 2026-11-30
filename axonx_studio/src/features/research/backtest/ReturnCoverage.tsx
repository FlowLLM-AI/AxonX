import { useTranslation } from "react-i18next";

export function ReturnCoverage({
  rows,
  columns,
  onCompleteRange,
}: {
  rows: Record<string, unknown>[];
  columns: string[];
  onCompleteRange: (start: number) => void;
}) {
  const { t } = useTranslation();
  const missing = rows.flatMap((row, index) =>
    columns.some((key) => {
      const value = row[key];
      return typeof value !== "number" || !Number.isFinite(value);
    })
      ? [index]
      : [],
  );
  if (!missing.length) return null;
  const completeStart = missing.at(-1)! + 1;
  return (
    <div className="return-coverage" role="status">
      <span>
        {t("backtest.return_data_gaps", {
          count: missing.length,
          date: String(rows[missing[0]].trade_date),
        })}
      </span>
      {completeStart < rows.length && (
        <button type="button" onClick={() => onCompleteRange(completeStart)}>
          {t("backtest.show_complete_range")}
        </button>
      )}
    </div>
  );
}
