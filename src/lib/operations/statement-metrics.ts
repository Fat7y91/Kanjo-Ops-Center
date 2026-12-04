import type { StatementRange } from "./types";

/**
 * Pure statement metrics shared by the modal, the Excel export and the tests.
 *
 * An order is counted once even when its journal entry touches the party more
 * than once. Only `operation` lines qualify, so attendance, settlements and
 * manual adjustments never inflate the delivered-order count.
 */

export type StatementOrderLine = {
  sourceType: string;
  sourceId?: string | null;
  orderNumber?: string | null;
};

export type StatementAmountLine = {
  debit: number;
  credit: number;
};

export function countStatementOrders(
  lines: readonly StatementOrderLine[],
): number {
  const orders = new Set<string>();
  for (const line of lines) {
    if (line.sourceType !== "operation") continue;
    const key = line.orderNumber?.trim() || line.sourceId?.trim() || "";
    if (key !== "") orders.add(key);
  }
  return orders.size;
}

export function statementTotals(lines: readonly StatementAmountLine[]): {
  debit: number;
  credit: number;
} {
  let debit = 0;
  let credit = 0;
  for (const line of lines) {
    debit += line.debit;
    credit += line.credit;
  }
  return { debit: round2(debit), credit: round2(credit) };
}

export function statementDay(value: string): string {
  return value.slice(0, 10);
}

const CAIRO_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The Cairo calendar day of a timestamp (`YYYY-MM-DD`).
 *
 * Journal entry dates are stored as the UTC date of the operation, which puts
 * an order delivered just after midnight on the previous day. Statements group
 * and sort by this true local day so a late-night order joins the right day.
 */
export function cairoDay(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return statementDay(value);
  const parts = CAIRO_DAY.formatToParts(date);
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  const year = part("year");
  const month = part("month");
  const day = part("day");
  return year && month && day ? `${year}-${month}-${day}` : statementDay(value);
}

export function withinStatementRange(
  day: string,
  range: StatementRange | null | undefined,
): boolean {
  if (!range) return true;
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
