"use client";

import { currencyMoney } from "@/lib/accounts/format";
import {
  statementClosingLabel,
  statementDayCountLabel,
  statementOrderCountLabel,
} from "@/lib/operations/format";
import { statementTotals } from "@/lib/operations/statement-metrics";
import type { PartyStatement } from "@/lib/operations/types";

export function StatementSummary({
  statement,
}: {
  statement: PartyStatement;
}) {
  const totals = statementTotals(statement.lines);
  const money = (value: number) => currencyMoney(value, statement.currency);
  const isCourier = statement.partyType === "courier";
  const courierOwes = isCourier && statement.balance > 0;

  const cards: {
    label: string;
    value: string;
    closing?: boolean;
  }[] = isCourier
    ? [
        {
          label: "إجمالي ما عليه (فروق تحصيل / سداد)",
          value: money(totals.debit),
        },
        {
          label: "إجمالي ما له (يوميات / أجور / مكافآت)",
          value: money(totals.credit),
        },
        {
          label: "أيام العمل",
          value: statementDayCountLabel(statement.workingDays ?? 0),
        },
      ]
    : [
        { label: "إجمالي المدين", value: money(totals.debit) },
        { label: "إجمالي الدائن", value: money(totals.credit) },
      ];

  cards.push({
    label: "عدد الطلبات",
    value: statementOrderCountLabel(statement.orderCount),
  });
  cards.push({
    label: `الرصيد الختامي · ${statementClosingLabel(
      statement.partyType,
      statement.balance,
    )}`,
    value: money(Math.abs(statement.balance)),
    closing: true,
  });

  return (
    <div
      className={`statement-summary ${
        isCourier ? "statement-summary-five" : ""
      }`}
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className={[
            card.closing ? "statement-summary-closing" : "",
            card.closing && courierOwes ? "statement-summary-owed" : "",
          ]
            .filter(Boolean)
            .join(" ") || undefined}
        >
          <span>{card.label}</span>
          <strong dir="ltr">{card.value}</strong>
        </div>
      ))}
    </div>
  );
}
