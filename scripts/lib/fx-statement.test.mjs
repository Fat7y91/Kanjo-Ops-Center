import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const { mapFxJournalLine, mapFxJournalLines, sumFxNet } = loadTsModule(
  path.join(projectRoot, "src/lib/accounts/fx-statement.ts"),
);

/**
 * An FX transfer posts to the journal, not the legacy Saudi snapshot the card
 * reads. These tests pin how a posted line becomes a treasury movement and how
 * its net movement is signed, so the Saudi balance always deducts the riyals
 * that left the bank.
 */

function line(overrides = {}) {
  return {
    id: "line-1",
    entry_id: "entry-fx",
    account_id: "acct-1000-sar",
    debit_minor: 0,
    credit_minor: 31599,
    memo: "تحويل صادر إلى مصر",
    entry: {
      entry_date: "2026-11-19",
      memo: "تحويل",
      created_at: "2026-11-19T10:00:00+00:00",
    },
    ...overrides,
  };
}

test("a credit on the bank account is an outgoing SAR movement", () => {
  const entry = mapFxJournalLine(line());

  assert.equal(entry.kind, "expense");
  assert.equal(entry.amount, 315.99);
  assert.equal(entry.currency, "SAR");
  assert.equal(entry.accountId, "acct-1000-sar");
  assert.equal(entry.entryId, "entry-fx");
  assert.equal(entry.label, "تحويل صادر إلى مصر");
  assert.equal(entry.occurredAt, "2026-11-19");
});

test("a debit on the bank account is an incoming movement", () => {
  const entry = mapFxJournalLine(
    line({ debit_minor: 10000, credit_minor: 0, memo: null }),
  );

  assert.equal(entry.kind, "deposit");
  assert.equal(entry.amount, 100);
  assert.equal(entry.label, "تحويل");
});

test("a zero-amount line maps to nothing", () => {
  assert.equal(mapFxJournalLine(line({ debit_minor: 0, credit_minor: 0 })), null);
  assert.deepEqual(mapFxJournalLines([line({ credit_minor: 0 })]), []);
});

test("net movement subtracts credits and adds debits", () => {
  const entries = mapFxJournalLines([
    line({ id: "out", credit_minor: 31599 }),
    line({ id: "in", debit_minor: 10000, credit_minor: 0 }),
  ]);

  assert.equal(sumFxNet(entries), -215.99);
});

test("the 19 Nov 2026 transfer nets the Saudi snapshot to 4,343.95", () => {
  const net = sumFxNet(mapFxJournalLines([line()]));
  const snapshotClosing = 4659.94;

  assert.equal(Math.round((snapshotClosing + net) * 100) / 100, 4343.95);
});
