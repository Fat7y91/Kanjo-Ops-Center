import { statementOrderCountLabel } from "./format";
import { round2 } from "./statement-metrics";
import type { PartyStatementLine } from "./types";

/**
 * Day-by-day grouping for the courier statement.
 *
 * A courier reads the sheet as a daily log: one divider per Cairo business day,
 * the attendance row first, the day's orders in delivery order, then any bonus
 * or settlement. Grouping is kept pure so the screen, the printed A4 and the
 * Excel export all agree on the day label, the order count and the day's net.
 */
export type StatementDayGroup = {
  /** Cairo business day, `YYYY-MM-DD`. */
  day: string;
  /** Long Arabic weekday + date, e.g. `الثلاثاء 24 نوفمبر 2026`. */
  label: string;
  /** Distinct orders delivered that day. */
  orderCount: number;
  orderCountLabel: string;
  /** Net payable to the courier for the day (credit − debit). */
  net: number;
  lines: PartyStatementLine[];
};

const DAY_FORMAT = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** A stable date-only parse that never drifts across a timezone boundary. */
function parseDay(day: string): Date | null {
  const parsed = new Date(day.length === 10 ? `${day}T12:00:00Z` : day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function statementDayLabel(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) return day;
  try {
    return DAY_FORMAT.format(parsed).replace(/،\s*/g, " ");
  } catch {
    return day;
  }
}

export function isStatementOrderLine(line: PartyStatementLine): boolean {
  return Boolean(line.orderNumber) || line.orderValue !== undefined;
}

/** Money Kanjo owes the courier; negative means the courier owes Kanjo. */
export function statementPayable(running: number): number {
  return round2(-running);
}

export function statementDayGroups(
  lines: readonly PartyStatementLine[],
): StatementDayGroup[] {
  const groups = new Map<string, StatementDayGroup>();

  for (const line of lines) {
    const day = line.businessDay || line.date.slice(0, 10);
    let group = groups.get(day);
    if (!group) {
      group = {
        day,
        label: statementDayLabel(day),
        orderCount: 0,
        orderCountLabel: statementOrderCountLabel(0),
        net: 0,
        lines: [],
      };
      groups.set(day, group);
    }
    group.lines.push(line);
  }

  return [...groups.values()]
    .sort((left, right) => left.day.localeCompare(right.day))
    .map((group) => {
      const orderKeys = new Set<string>();
      for (const line of group.lines) {
        if (isStatementOrderLine(line)) {
          orderKeys.add(line.orderNumber?.trim() || line.id);
        }
      }
      const net = group.lines.reduce(
        (total, line) => total + line.credit - line.debit,
        0,
      );
      return {
        ...group,
        orderCount: orderKeys.size,
        orderCountLabel: statementOrderCountLabel(orderKeys.size),
        net: round2(net),
      };
    });
}
