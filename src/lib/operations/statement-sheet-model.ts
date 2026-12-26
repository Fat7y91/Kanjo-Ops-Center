import { cairoTime } from "@/lib/accounts/format";

import {
  statementLineDescription,
  statementOrderCountLabel,
} from "./format";
import {
  statementDayGroups,
  statementPayable,
} from "./statement-days";
import { statementTotals } from "./statement-metrics";
import type { PartyStatement } from "./types";

/**
 * The tabular model behind the Excel export, kept pure so it can be unit tested
 * without touching the DOM or the ExcelJS runtime.
 *
 * A merchant statement carries an extra `مندوب التوصيل` column: the merchant
 * is settling orders that a courier delivered, so the courier name belongs next
 * to the order reference. A courier's own statement instead reads as a daily
 * log: a time column, a plain description, and positive payable running balance
 * grouped under one header per Cairo business day.
 */
export type StatementSheetDayHeader = {
  /** Index into `rows` where the divider is inserted. */
  index: number;
  label: string;
  orderCountLabel: string;
  net: number;
};

export type StatementSheetModel = {
  title: string;
  partyName: string;
  partyTypeLabel: string;
  currency: string;
  periodLabel: string;
  orderCount: number;
  orderCountLabel: string;
  workingDays: number | null;
  debit: number;
  credit: number;
  closing: number;
  headers: string[];
  rows: (string | number)[][];
  totals: (string | number)[];
  /** Courier only: day dividers to print before the row at each index. */
  dayHeaders?: StatementSheetDayHeader[];
  /** 1-based index of the first money column. */
  amountStart: number;
  /** 1-based index of the reference column, which may wrap. */
  referenceColumn: number;
};

const MERCHANT_HEADERS = ["التاريخ", "المرجع", "مندوب التوصيل", "مدين", "دائن", "الرصيد"];
const COURIER_HEADERS = [
  "الوقت",
  "البيان والتفاصيل",
  "عليه (فرق تحصيل / سداد)",
  "له (يومية / أجر / مكافأة)",
  "الرصيد المستحق للمندوب",
];

function periodLabel(statement: PartyStatement): string {
  const { from, to } = statement.period;
  if (!from && !to) return "كل الفترات";
  return `${from ?? "البداية"} ← ${to ?? "الآن"}`;
}

function merchantReference(line: PartyStatement["lines"][number]): string {
  if (line.orderNumber) return `طلب #${line.orderNumber}`;
  return line.memo ? `${line.reference} — ${line.memo}` : line.reference;
}

export function buildStatementSheet(
  statement: PartyStatement,
): StatementSheetModel {
  const totals = statementTotals(statement.lines);
  const isMerchant = statement.partyType === "merchant";

  const headers = isMerchant ? MERCHANT_HEADERS : COURIER_HEADERS;
  const rows: (string | number)[][] = [];
  const dayHeaders: StatementSheetDayHeader[] = [];

  if (isMerchant) {
    for (const line of statement.lines) {
      rows.push([
        line.date,
        merchantReference(line),
        line.courierName?.trim() || "—",
        line.debit,
        line.credit,
        line.running,
      ]);
    }
  } else {
    for (const group of statementDayGroups(statement.lines)) {
      dayHeaders.push({
        index: rows.length,
        label: group.label,
        orderCountLabel: group.orderCountLabel,
        net: group.net,
      });
      for (const line of group.lines) {
        rows.push([
          line.occurredAt ? cairoTime(line.occurredAt) : "—",
          statementLineDescription(line, statement.currency),
          line.debit,
          line.credit,
          statementPayable(line.running),
        ]);
      }
    }
  }

  const totalsRow = isMerchant
    ? ["الإجمالي", "", "", totals.debit, totals.credit, statement.balance]
    : [
        "الإجمالي",
        "",
        totals.debit,
        totals.credit,
        statementPayable(statement.balance),
      ];

  return {
    title: isMerchant ? "كشف حساب تاجر" : "كشف حساب مندوب توصيل",
    partyName: statement.partyName,
    partyTypeLabel: isMerchant ? "تاجر" : "مندوب توصيل",
    currency: statement.currency,
    periodLabel: periodLabel(statement),
    orderCount: statement.orderCount,
    orderCountLabel: statementOrderCountLabel(statement.orderCount),
    workingDays: statement.workingDays ?? null,
    debit: totals.debit,
    credit: totals.credit,
    closing: isMerchant ? statement.balance : statementPayable(statement.balance),
    headers,
    rows,
    totals: totalsRow,
    dayHeaders: isMerchant ? undefined : dayHeaders,
    amountStart: headers.indexOf(isMerchant ? "مدين" : "عليه (فرق تحصيل / سداد)") + 1,
    referenceColumn: headers.indexOf(isMerchant ? "المرجع" : "البيان والتفاصيل") + 1,
  };
}
