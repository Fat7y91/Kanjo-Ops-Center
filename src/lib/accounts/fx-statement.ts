import type { LedgerEntry } from "./types";

/**
 * Pure shaping of posted FX journal lines into treasury movements.
 *
 * The Saudi treasury balance is a legacy statement snapshot, but an FX transfer
 * posts to the double-entry journal (`1000-SAR`), not the snapshot. These
 * helpers turn those journal lines into the same `LedgerEntry` shape the
 * treasury screen already renders, so the riyals that left the bank show up on
 * the card and statement and the balance reconciles. Kept free of I/O so the
 * mapping and the net arithmetic are unit-testable.
 */

/** One FX journal line joined to its entry, as PostgREST returns it. */
export type FxJournalLine = {
  id: string;
  entry_id: string;
  account_id: string;
  debit_minor: number | string;
  credit_minor: number | string;
  memo: string | null;
  entry: {
    entry_date: string | null;
    memo: string | null;
    created_at: string | null;
  } | null;
};

function clean(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

/**
 * Turns a posted FX journal line into a treasury movement.
 *
 * A debit on the bank account is riyals in (possible on a reversal); a credit is
 * riyals out. The line is already denominated in the account currency, so no
 * rate is applied — the journal records the converted amount.
 */
export function mapFxJournalLine(line: FxJournalLine): LedgerEntry | null {
  const debit = Number(line.debit_minor);
  const credit = Number(line.credit_minor);
  const minor = debit > 0 ? debit : credit;
  if (!Number.isFinite(minor) || minor <= 0) return null;

  return {
    id: line.id,
    entryId: line.entry_id,
    accountId: line.account_id,
    kind: debit > 0 ? "deposit" : "expense",
    label: clean(line.memo) || clean(line.entry?.memo) || "تحويل عملات",
    counterparty: "وسيط تحويل العملات",
    amount: Math.round(minor) / 100,
    currency: "SAR",
    occurredAt: line.entry?.entry_date ?? "",
    recordedBy: "",
    recordedAt: line.entry?.created_at ?? "",
  };
}

export function mapFxJournalLines(
  lines: readonly FxJournalLine[],
): LedgerEntry[] {
  return lines
    .map(mapFxJournalLine)
    .filter((entry): entry is LedgerEntry => entry !== null);
}

/** Net riyal movement: debits minus credits, in major units. */
export function sumFxNet(entries: readonly LedgerEntry[]): number {
  const minor = entries.reduce(
    (total, entry) =>
      total + (entry.kind === "deposit" ? 1 : -1) * Math.round(entry.amount * 100),
    0,
  );
  return minor / 100;
}
