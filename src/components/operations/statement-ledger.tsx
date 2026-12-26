"use client";

import type { KeyboardEvent } from "react";

import {
  cairoDateTime,
  cairoTime,
  currencyMoney,
  shortDate,
} from "@/lib/accounts/format";
import {
  statementCourierOrderBreakdown,
  statementLineParts,
} from "@/lib/operations/format";
import {
  statementDayGroups,
  statementPayable,
  type StatementDayGroup,
} from "@/lib/operations/statement-days";
import { statementTotals } from "@/lib/operations/statement-metrics";
import type {
  PartyStatement,
  PartyStatementLine,
} from "@/lib/operations/types";

type StatementLedgerProps = {
  statement: PartyStatement;
  onOpenEntry?: (entryId: string) => void;
};

type Money = (value: number) => string;

const COURIER_HEADERS = [
  "الوقت",
  "البيان والتفاصيل",
  "عليه (فرق تحصيل / سداد)",
  "له (يومية / أجر / مكافأة)",
  "الرصيد المستحق للمندوب",
];

function payableText(payable: number, money: Money): string {
  if (payable < 0) return `${money(Math.abs(payable))} (عليه للشركة)`;
  return money(payable);
}

function payableClass(payable: number): string {
  return payable < 0 ? "statement-balance-owed" : "statement-balance-due";
}

function dayNetText(net: number, money: Money): string {
  if (net < 0) return `-${money(Math.abs(net))}`;
  return `+${money(net)}`;
}

function rowInteractivity(line: PartyStatementLine, onOpenEntry?: (id: string) => void) {
  if (!onOpenEntry) return {};
  return {
    className: "statement-row-clickable",
    onClick: () => onOpenEntry(line.entryId),
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onOpenEntry(line.entryId);
      }
    },
    tabIndex: 0,
    role: "button" as const,
    "aria-label": `عرض تفاصيل حركة ${line.reference}`,
  };
}

function LedgerRow({
  line,
  isCourier,
  currency,
  money,
  onOpenEntry,
}: {
  line: PartyStatementLine;
  isCourier: boolean;
  currency: PartyStatement["currency"];
  money: Money;
  onOpenEntry?: (entryId: string) => void;
}) {
  const parts = statementLineParts(line, currency);
  const secondary = parts.tail.replace(/^\s*—\s*/, "").trim();
  const payable = isCourier ? statementPayable(line.running) : line.running;
  const order = isCourier ? statementCourierOrderBreakdown(line) : null;

  return (
    <tr {...rowInteractivity(line, onOpenEntry)}>
      <td className="statement-when" dir={isCourier ? "ltr" : undefined}>
        {isCourier
          ? line.occurredAt
            ? cairoTime(line.occurredAt)
            : "—"
          : line.occurredAt
            ? cairoDateTime(line.occurredAt)
            : shortDate(line.date)}
      </td>
      <td>
        {order ? (
          <span className="statement-desc">
            <span className="statement-order-badge">
              طلب <bdi dir="ltr">#{order.orderNumber ?? "—"}</bdi>
            </span>
            <span className="statement-order-breakdown">
              قيمة الطلب: <bdi dir="ltr">{money(order.value)}</bdi>
              {" · "}المحصّل: <bdi dir="ltr">{money(order.collected)}</bdi>
              {" · "}أجر التوصيل: <bdi dir="ltr">{money(order.cut)}</bdi>
            </span>
          </span>
        ) : (
          <span
            className="statement-desc"
            title={`${line.reference}${line.memo ? ` — ${line.memo}` : ""}`}
          >
            <span className="statement-desc-main">
              {parts.lead}
              {parts.courierName ? (
                <span className="statement-courier">
                  المندوب: {parts.courierName}
                </span>
              ) : null}
            </span>
            {secondary ? (
              <span className="statement-desc-sub">{secondary}</span>
            ) : null}
          </span>
        )}
      </td>
      <td dir="ltr">
        {line.debit > 0 ? (
          <span className={isCourier ? "statement-amount-debit" : undefined}>
            {money(line.debit)}
          </span>
        ) : (
          <span className={isCourier ? "statement-amount-empty" : undefined}>
            —
          </span>
        )}
      </td>
      <td dir="ltr">
        {line.credit > 0 ? (
          <span className={isCourier ? "statement-amount-credit" : undefined}>
            {money(line.credit)}
          </span>
        ) : (
          <span className={isCourier ? "statement-amount-empty" : undefined}>
            —
          </span>
        )}
      </td>
      <td dir="ltr" className={isCourier ? payableClass(payable) : undefined}>
        {isCourier ? payableText(payable, money) : money(payable)}
      </td>
    </tr>
  );
}

function DayGroup({
  group,
  currency,
  money,
  onOpenEntry,
}: {
  group: StatementDayGroup;
  currency: PartyStatement["currency"];
  money: Money;
  onOpenEntry?: (entryId: string) => void;
}) {
  return (
    <>
      <tr className="statement-day-row">
        <td colSpan={5}>
          <div className="statement-day-bar">
            <span className="statement-day-label">{group.label}</span>
            <span className="statement-day-pills">
              <span
                className="statement-day-pill"
                dir={group.orderCount > 0 ? "ltr" : "rtl"}
              >
                {group.orderCountLabel}
              </span>
              <span
                className={`statement-day-pill statement-day-net${
                  group.net < 0 ? " is-owed" : ""
                }`}
              >
                صافي اليوم: {dayNetText(group.net, money)}
              </span>
            </span>
          </div>
        </td>
      </tr>
      {group.lines.map((line) => (
        <LedgerRow
          key={line.id}
          line={line}
          isCourier
          currency={currency}
          money={money}
          onOpenEntry={onOpenEntry}
        />
      ))}
    </>
  );
}

export function StatementLedger({ statement, onOpenEntry }: StatementLedgerProps) {
  const isCourier = statement.partyType === "courier";
  const money: Money = (value) => currencyMoney(value, statement.currency);
  const totals = statementTotals(statement.lines);
  const groups = isCourier ? statementDayGroups(statement.lines) : [];
  const closing = statementPayable(statement.balance);

  return (
    <table
      className={`breakdown-journal statement-table${
        isCourier ? " statement-table-courier" : ""
      }`}
    >
      <thead>
        <tr>
          {isCourier ? (
            COURIER_HEADERS.map((header) => <th key={header}>{header}</th>)
          ) : (
            <>
              <th>التاريخ والوقت</th>
              <th>المرجع</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {isCourier
          ? groups.map((group) => (
              <DayGroup
                key={group.day}
                group={group}
                currency={statement.currency}
                money={money}
                onOpenEntry={onOpenEntry}
              />
            ))
          : statement.lines.map((line) => (
              <LedgerRow
                key={line.id}
                line={line}
                isCourier={false}
                currency={statement.currency}
                money={money}
                onOpenEntry={onOpenEntry}
              />
            ))}
      </tbody>
      <tfoot>
        <tr>
          <td className="statement-total-label">الإجمالي</td>
          <td />
          <td dir="ltr">{money(totals.debit)}</td>
          <td dir="ltr">{money(totals.credit)}</td>
          <td dir="ltr" className={isCourier ? payableClass(closing) : undefined}>
            {isCourier ? payableText(closing, money) : money(statement.balance)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
