import type { ClearingPartyType, PartyStatementLine } from "./types";
import { cairoDay, statementDay } from "./statement-metrics";

/**
 * Pure construction of a party statement's display lines.
 *
 * Kept apart from the Supabase read so the courier-enrichment rule is unit
 * testable: on a merchant statement every order line names the courier who
 * delivered it, resolved from the roster and falling back to a name snapshotted
 * on the operation row. A missing courier leaves the tag off rather than
 * printing a placeholder.
 *
 * Rows are also put into true chronological order before the running balance is
 * computed: the Cairo business day, then attendance, then orders earliest-first,
 * then bonuses/settlements. The journal's insertion order is meaningless to a
 * courier reading the page.
 */

/** The operation facts a statement line needs to describe an order. */
export type StatementOperationFact = {
  orderNumber: string;
  occurredAt: string;
  /** Exact delivery timestamp; the true time an order belongs to. */
  deliveredAt?: string | null;
  orderValueMinor: number;
  commissionPercent: number | null;
  courierId: string | null;
  /** Courier name snapshotted on the operation row, when the schema has one. */
  courierName: string | null;
};

/** A journal line as the statement repository returns it. */
export type StatementJournalRow = {
  id: string;
  entryId: string;
  date: string;
  reference: string;
  memo: string;
  debitMinor: number;
  creditMinor: number;
  sourceType: string;
  sourceId: string | null;
};

type SortableRow = {
  row: StatementJournalRow;
  fact: StatementOperationFact | undefined;
  index: number;
  day: string;
  at: number;
  rank: number;
};

function resolveCourierName(
  partyType: ClearingPartyType,
  fact: StatementOperationFact | undefined,
  courierNames: ReadonlyMap<string, string>,
): string | null {
  // Only a merchant statement shows the courier: on a courier's own statement
  // the courier is the account owner, so the tag would be redundant noise.
  if (partyType !== "merchant" || !fact) return null;

  const resolved = fact.courierId
    ? courierNames.get(fact.courierId)?.trim()
    : "";
  return resolved || fact.courierName?.trim() || null;
}

function isAttendanceRow(row: StatementJournalRow): boolean {
  return (
    row.sourceType === "courier_attendance" ||
    row.memo.includes("الحضور اليومي") ||
    row.reference.startsWith("حضور يومي")
  );
}

/** Attendance first, then orders, then any bonus/adjustment/settlement. */
function rowRank(row: StatementJournalRow, fact: StatementOperationFact | undefined): number {
  if (isAttendanceRow(row)) return 0;
  if (fact) return 1;
  return 2;
}

function sortableRow(
  row: StatementJournalRow,
  fact: StatementOperationFact | undefined,
  index: number,
): SortableRow {
  const stamp = fact?.deliveredAt?.trim() || fact?.occurredAt;
  const at = stamp ? Date.parse(stamp) : Number.NaN;
  const fallback = Date.parse(row.date);
  const day = stamp
    ? cairoDay(stamp)
    : statementDay(row.date);
  return {
    row,
    fact,
    index,
    day,
    at: Number.isFinite(at) ? at : Number.isFinite(fallback) ? fallback : 0,
    rank: rowRank(row, fact),
  };
}

export function buildPartyStatementLines(args: {
  rows: readonly StatementJournalRow[];
  facts: ReadonlyMap<string, StatementOperationFact>;
  courierNames: ReadonlyMap<string, string>;
  partyType: ClearingPartyType;
  openingMinor: number;
}): PartyStatementLine[] {
  const prepared = args.rows
    .map((row, index) =>
      sortableRow(
        row,
        row.sourceType === "operation" && row.sourceId
          ? args.facts.get(row.sourceId)
          : undefined,
        index,
      ),
    )
    .sort((left, right) => {
      if (left.day !== right.day) return left.day < right.day ? -1 : 1;
      if (left.rank !== right.rank) return left.rank - right.rank;
      if (left.at !== right.at) return left.at - right.at;
      return left.index - right.index;
    });

  let runningMinor = args.openingMinor;

  return prepared.map(({ row, fact, day }) => {
    runningMinor += row.debitMinor - row.creditMinor;
    const deliveredAt = fact?.deliveredAt?.trim() || fact?.occurredAt;

    return {
      id: row.id,
      entryId: row.entryId,
      date: row.date,
      businessDay: day,
      reference: row.reference,
      memo: row.memo,
      debit: Math.round(row.debitMinor) / 100,
      credit: Math.round(row.creditMinor) / 100,
      running: Math.round(runningMinor) / 100,
      orderNumber: fact?.orderNumber,
      occurredAt: deliveredAt,
      orderValue:
        fact && Number.isFinite(fact.orderValueMinor)
          ? Math.round(fact.orderValueMinor) / 100
          : undefined,
      commissionPercent: fact?.commissionPercent ?? undefined,
      courierName: resolveCourierName(args.partyType, fact, args.courierNames),
    };
  });
}
