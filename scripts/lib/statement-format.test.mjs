import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const accounts = loadTsModule(
  path.join(projectRoot, "src/lib/accounts/format.ts"),
);
const operations = loadTsModule(
  path.join(projectRoot, "src/lib/operations/format.ts"),
);
const days = loadTsModule(
  path.join(projectRoot, "src/lib/operations/statement-days.ts"),
);

/**
 * The statement row must let a merchant match a POS order at a glance, so the
 * order number, Cairo clock time, subtotal and commission rate are pinned here.
 */

test("merchant order rows name the order, value and commission", () => {
  const text = operations.statementLineDescription(
    {
      id: "line-1",
      entryId: "entry-1",
      date: "2026-11-19",
      reference: "عملية 149257",
      memo: "عمولة مستحقة على التاجر",
      debit: 22.5,
      credit: 0,
      running: 22.5,
      orderNumber: "149257",
      occurredAt: "2026-11-19T18:15:00Z",
      orderValue: 150,
      commissionPercent: 15,
    },
    "EGP",
  );

  assert.ok(text.startsWith("طلب #149257 — قيمة الطلب:"));
  assert.ok(text.includes(accounts.currencyMoney(150, "EGP")));
  assert.ok(text.includes("(عمولة 15%)"));
  assert.ok(!text.includes("المندوب:"));
});

test("merchant order rows name the assigned courier", () => {
  const text = operations.statementLineDescription(
    {
      id: "line-1b",
      entryId: "entry-1b",
      date: "2026-11-19",
      reference: "عملية 149257",
      memo: "عمولة مستحقة على التاجر",
      debit: 22.5,
      credit: 0,
      running: 22.5,
      orderNumber: "149257",
      occurredAt: "2026-11-19T18:15:00Z",
      orderValue: 150,
      commissionPercent: 15,
      courierName: "يوسف علي",
    },
    "EGP",
  );

  assert.ok(text.startsWith("طلب #149257 · المندوب: يوسف علي — قيمة الطلب:"));
  assert.ok(text.includes(accounts.currencyMoney(150, "EGP")));
});

test("a blank courier name leaves the tag off", () => {
  const text = operations.statementLineDescription({
    id: "line-1c",
    entryId: "entry-1c",
    date: "2026-11-19",
    reference: "عملية 149257",
    memo: "عمولة مستحقة على التاجر",
    debit: 22.5,
    credit: 0,
    running: 22.5,
    orderNumber: "149257",
    orderValue: 150,
    commissionPercent: 15,
    courierName: "   ",
  });

  assert.ok(!text.includes("المندوب:"));
});

test("statementLineParts exposes the courier separately from the sentence", () => {
  const parts = operations.statementLineParts({
    id: "line-1d",
    entryId: "entry-1d",
    date: "2026-11-19",
    reference: "عملية 149257",
    memo: "عمولة مستحقة على التاجر",
    debit: 22.5,
    credit: 0,
    running: 22.5,
    orderNumber: "149257",
    orderValue: 150,
    commissionPercent: 15,
    courierName: "يوسف علي",
  });

  assert.equal(parts.lead, "طلب #149257");
  assert.equal(parts.courierName, "يوسف علي");
  assert.ok(parts.tail.startsWith(" — قيمة الطلب:"));
});

test("statementOrderCountLabel respects Arabic plural forms", () => {
  assert.equal(operations.statementOrderCountLabel(0), "0 طلب");
  assert.equal(operations.statementOrderCountLabel(1), "1 طلب");
  assert.equal(operations.statementOrderCountLabel(2), "2 طلبان");
  assert.equal(operations.statementOrderCountLabel(10), "10 طلبات");
  assert.equal(operations.statementOrderCountLabel(11), "11 طلب");
  assert.equal(operations.statementOrderCountLabel(120), "120 طلب");
});

test("a day with no orders reads as an attendance-only note", () => {
  assert.equal(
    operations.statementDayOrderLabel(0),
    "حضور يومي فقط (بدون طلبات)",
  );
  assert.equal(operations.statementDayOrderLabel(3), "3 طلبات");
});

test("statementDayCountLabel pluralises working days", () => {
  assert.equal(operations.statementDayCountLabel(1), "1 يوم");
  assert.equal(operations.statementDayCountLabel(2), "2 يومان");
  assert.equal(operations.statementDayCountLabel(5), "5 أيام");
  assert.equal(operations.statementDayCountLabel(15), "15 يوم");
});

test("a courier net-order row yields a structured breakdown", () => {
  const breakdown = operations.statementCourierOrderBreakdown({
    id: "line-b",
    entryId: "entry-b",
    date: "2026-11-27",
    reference: "عملية 153978",
    memo: "صافي الطلب: قيمة 99.00 − محصّل 118.00 + أجر 14.00",
    debit: 0,
    credit: 0,
    running: 0,
    orderNumber: "153978",
  });

  assert.deepEqual(breakdown, {
    orderNumber: "153978",
    value: 99,
    collected: 118,
    cut: 14,
  });
  assert.equal(
    operations.statementCourierOrderBreakdown({
      id: "line-c",
      entryId: "entry-c",
      date: "2026-11-27",
      reference: "تسوية",
      memo: "تسوية",
      debit: 10,
      credit: 0,
      running: 10,
    }),
    null,
  );
});

test("the exact Cairo clock time is shown without Arabic-Indic digits", () => {
  assert.equal(
    accounts.cairoDateTime("2026-11-19T18:15:00Z"),
    "19 نوفمبر 2026 · 08:15 م",
  );
});

test("a courier order row keeps its net-order breakdown", () => {
  const text = operations.statementLineDescription({
    id: "line-2",
    entryId: "entry-2",
    date: "2026-11-19",
    reference: "عملية 149250",
    memo: "صافي الطلب: قيمة 260.00 − محصّل 229.00 + أجر 7.00",
    debit: 0,
    credit: 38,
    running: -38,
    orderNumber: "149250",
    occurredAt: "2026-11-19T08:00:00Z",
    orderValue: 260,
    commissionPercent: null,
  });

  assert.ok(text.startsWith("طلب #149250 (قيمة 260"));
});

test("courier days group in chronological order with a net payable", () => {
  const groups = days.statementDayGroups([
    {
      id: "a",
      entryId: "e-a",
      date: "2026-11-24",
      businessDay: "2026-11-24",
      reference: "حضور يومي",
      memo: "الحضور اليومي",
      debit: 0,
      credit: 165,
      running: -165,
    },
    {
      id: "b",
      entryId: "e-b",
      date: "2026-11-24",
      businessDay: "2026-11-24",
      reference: "عملية 150981",
      memo: "صافي الطلب: قيمة 120.00 − محصّل 139.00 + أجر 7.00",
      debit: 0,
      credit: 7,
      running: -172,
      orderNumber: "150981",
    },
    {
      id: "c",
      entryId: "e-c",
      date: "2026-11-23",
      businessDay: "2026-11-23",
      reference: "تسوية",
      memo: "تسوية",
      debit: 10,
      credit: 0,
      running: -162,
    },
  ]);

  assert.deepEqual(
    groups.map((group) => group.day),
    ["2026-11-23", "2026-11-24"],
  );
  assert.equal(groups[0].net, -10);
  assert.equal(groups[0].orderCount, 0);
  assert.equal(
    groups[0].orderCountLabel,
    "حضور يومي فقط (بدون طلبات)",
  );
  assert.equal(groups[1].orderCount, 1);
  assert.equal(groups[1].net, 172);
  assert.equal(groups[1].orderCountLabel, "1 طلب");
  assert.match(groups[1].label, /24 نوفمبر 2026/);
});

test("courier payable is positive when Kanjo owes the courier", () => {
  assert.equal(days.statementPayable(-1262.79), 1262.79);
  assert.equal(days.statementPayable(50), -50);
});
