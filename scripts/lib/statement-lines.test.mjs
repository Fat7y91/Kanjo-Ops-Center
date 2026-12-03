import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const lines = loadTsModule(
  path.join(projectRoot, "src/lib/operations/statement-lines.ts"),
);

function journalRow(overrides = {}) {
  return {
    id: "row-1",
    entryId: "entry-1",
    date: "2026-11-19",
    reference: "عملية 149257",
    memo: "عمولة مستحقة على التاجر",
    debitMinor: 2250,
    creditMinor: 0,
    sourceType: "operation",
    sourceId: "op-1",
    ...overrides,
  };
}

function operationFact(overrides = {}) {
  return {
    orderNumber: "149257",
    occurredAt: "2026-11-19T18:15:00Z",
    orderValueMinor: 15000,
    commissionPercent: 15,
    courierId: "courier-1",
    courierName: null,
    ...overrides,
  };
}

function build(args = {}) {
  return lines.buildPartyStatementLines({
    rows: [journalRow()],
    facts: new Map([["op-1", operationFact()]]),
    courierNames: new Map([["courier-1", "يوسف علي"]]),
    partyType: "merchant",
    openingMinor: 1000,
    ...args,
  });
}

test("merchant orders resolve the courier and keep the running balance", () => {
  const [line] = build();

  assert.equal(line.courierName, "يوسف علي");
  assert.equal(line.orderNumber, "149257");
  assert.equal(line.orderValue, 150);
  assert.equal(line.commissionPercent, 15);
  assert.deepEqual(
    [line.debit, line.credit, line.running],
    [22.5, 0, 32.5],
  );
});

test("a roster miss falls back to the name snapshotted on the fact", () => {
  const [line] = build({
    courierNames: new Map([["courier-1", "   "]]),
    facts: new Map([["op-1", operationFact({ courierName: "أحمد سمير" })]]),
  });

  assert.equal(line.courierName, "أحمد سمير");
});

test("courier statements never tag the account owner as a courier", () => {
  const [line] = build({ partyType: "courier", rows: [journalRow({ creditMinor: 3800 })] });

  assert.equal(line.courierName, null);
  assert.equal(line.credit, 38);
});

test("a line without a courier stays untagged rather than using a placeholder", () => {
  const [line] = build({
    facts: new Map([["op-1", operationFact({ courierId: null, courierName: null })]]),
  });

  assert.equal(line.courierName, null);
});

test("non-order journal lines carry no order or courier fields", () => {
  const [line] = build({
    rows: [
      journalRow({
        sourceType: "manual_adjustment",
        sourceId: null,
        debitMinor: 500,
        creditMinor: 0,
        memo: "تسوية يدوية",
      }),
    ],
  });

  assert.equal(line.orderNumber, undefined);
  assert.equal(line.orderValue, undefined);
  assert.equal(line.courierName, null);
  assert.equal(line.running, 15);
});

function courierRow(overrides = {}) {
  return {
    id: "row-1",
    entryId: "entry-1",
    date: "2026-11-24",
    reference: "حركة",
    memo: "",
    debitMinor: 0,
    creditMinor: 0,
    sourceType: "operation",
    sourceId: "op-1",
    ...overrides,
  };
}

function courierFact(overrides = {}) {
  return {
    orderNumber: "150000",
    occurredAt: "2026-11-24T12:00:00Z",
    deliveredAt: "2026-11-24T12:00:00Z",
    orderValueMinor: 10000,
    commissionPercent: null,
    courierId: "courier-1",
    courierName: null,
    ...overrides,
  };
}

test("courier lines are ordered attendance, then orders by delivery time, then adjustments", () => {
  const facts = new Map([
    ["op-c", courierFact({ orderNumber: "150003", deliveredAt: "2026-11-24T17:41:00Z" })],
    ["op-a", courierFact({ orderNumber: "150001", deliveredAt: "2026-11-24T01:39:00Z" })],
    ["op-b", courierFact({ orderNumber: "150002", deliveredAt: "2026-11-24T05:08:00Z" })],
    ["op-next", courierFact({ orderNumber: "150004", deliveredAt: "2026-11-28T22:30:00Z" })],
  ]);
  const built = lines.buildPartyStatementLines({
    rows: [
      courierRow({
        id: "adjust",
        sourceType: "manual_adjustment",
        sourceId: null,
        debitMinor: 10000,
        memo: "تسوية",
      }),
      courierRow({ id: "c", sourceId: "op-c", creditMinor: 700 }),
      courierRow({ id: "a", sourceId: "op-a", creditMinor: 500 }),
      courierRow({
        id: "attendance",
        sourceType: "courier_attendance",
        sourceId: null,
        creditMinor: 16500,
        reference: "حضور يومي · 24 نوفمبر",
        memo: "الحضور اليومي",
      }),
      courierRow({ id: "b", sourceId: "op-b", creditMinor: 600 }),
      courierRow({
        id: "next",
        date: "2026-11-29",
        sourceId: "op-next",
        creditMinor: 900,
      }),
    ],
    facts,
    courierNames: new Map(),
    partyType: "courier",
    openingMinor: 0,
  });

  assert.deepEqual(
    built.map((line) => line.id),
    ["attendance", "a", "b", "c", "adjust", "next"],
  );
  assert.deepEqual(
    built.slice(0, 5).map((line) => line.businessDay),
    ["2026-11-24", "2026-11-24", "2026-11-24", "2026-11-24", "2026-11-24"],
  );
  // A 00:30 Cairo delivery still belongs to 29 Nov even though its UTC stamp is
  // the evening of the 28th, and it sorts after the 24 Nov block.
  assert.equal(built[5].businessDay, "2026-11-29");
});

test("the running balance follows the chronological order", () => {
  const facts = new Map([
    ["op-b", courierFact({ orderNumber: "150002", deliveredAt: "2026-11-24T17:41:00Z" })],
    ["op-a", courierFact({ orderNumber: "150001", deliveredAt: "2026-11-24T01:39:00Z" })],
  ]);
  const built = lines.buildPartyStatementLines({
    rows: [
      courierRow({ id: "late", sourceId: "op-b", creditMinor: 700 }),
      courierRow({ id: "early", sourceId: "op-a", creditMinor: 500 }),
    ],
    facts,
    courierNames: new Map(),
    partyType: "courier",
    openingMinor: 0,
  });

  assert.deepEqual(
    built.map((line) => [line.id, line.running]),
    [
      ["early", -5],
      ["late", -12],
    ],
  );
});
