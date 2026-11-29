import { useTranslation } from "react-i18next";
import { ReportTable, type Column } from "../operations/ReportTable";

export function PortfolioLedger({
  tables,
  date,
}: {
  tables: Record<string, Record<string, unknown>[]>;
  date: string;
}) {
  const { t } = useTranslation();
  const column = (key: string, format?: Column["format"]): Column => ({
    key,
    label: t(`onlineReport.columns.${key}`),
    format,
  });
  const sections: { role: string; columns: Column[] }[] = [
    {
      role: "positions",
      columns: [
        column("ts_code"),
        column("name"),
        column("entry_date"),
        column("planned_exit_date"),
        column("weight", "percent"),
        column("market_value", "score"),
        column("exit_delayed"),
      ],
    },
    {
      role: "orders",
      columns: [
        column("ts_code"),
        column("side"),
        column("status"),
        column("reason"),
        column("notional", "score"),
        column("fee", "score"),
      ],
    },
    {
      role: "trades",
      columns: [
        column("ts_code"),
        column("entry_date"),
        column("exit_date"),
        column("realized_return", "percent"),
        column("fee", "score"),
      ],
    },
  ];
  return (
    <div className="portfolio-ledger">
      {sections.map(({ role, columns }) => (
        <section key={role}>
          <h3>{t(`onlineReport.${role}`)}</h3>
          <ReportTable
            rows={(tables[role] || []).filter(
              (row) =>
                row[role === "trades" ? "exit_date" : "trade_date"] === date,
            )}
            columns={columns}
          />
        </section>
      ))}
    </div>
  );
}
