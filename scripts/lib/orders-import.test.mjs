import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const importer = loadTsModule(
  path.join(projectRoot, "src/lib/operations/orders-import.ts"),
);

/**
 * The bulk import is the one path where a spreadsheet can move money in bulk.
 * These tests pin the row-level rules: recognised parties, positive totals, a
 * known payment method and a real date, with a precise skip reason otherwise.
 */

const roster = {
  merchants: new Map([
    [importer.partyKey("مطعم النور"), "m-1"],
    [importer.partyKey("كافيه روما"), "m-2"],
  ]),
  couriers: new Map([
    [importer.partyKey("أحمد سيد"), "c-1"],
    [importer.partyKey("محمد علي"), "c-2"],
  ]),
};

function row(overrides = {}) {
  return {
    order_id: "ORD-1",
    vendor: "مطعم النور",
    delivery_partner: "أحمد سيد",
    payment_method: "COD",
    total: "250",
    courier_fee: "25",
    date: "2026-11-11",
    ...overrides,
  };
}

test("a valid row maps to a candidate with the roster ids", () => {
  const plan = importer.planImport([row()], roster);
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.issues.length, 0);
  const candidate = plan.candidates[0];
  assert.equal(candidate.merchantId, "m-1");
  assert.equal(candidate.courierId, "c-1");
  assert.equal(candidate.paymentMethod, "COD");
  assert.equal(candidate.orderValue, 250);
  assert.equal(candidate.deliveryFee, 25);
  assert.equal(candidate.occurredAt, "2026-11-10T22:00:00.000Z");
});

test("an unknown vendor is reported, not guessed", () => {
  const plan = importer.planImport([row({ vendor: "غير موجود" })], roster);
  assert.equal(plan.candidates.length, 0);
  assert.match(plan.issues[0].message, /تاجر غير معروف/);
});

test("an unknown courier is reported", () => {
  const plan = importer.planImport(
    [row({ delivery_partner: "مجهول" })],
    roster,
  );
  assert.equal(plan.candidates.length, 0);
  assert.match(plan.issues[0].message, /مندوب توصيل غير معروف/);
});

test("an unknown courier is collected when the operator opted to create it", () => {
  const plan = importer.planImport(
    [row({ delivery_partner: "مجهول" })],
    roster,
    { createMissingCouriers: true },
  );
  assert.equal(plan.issues.length, 0);
  assert.deepEqual(plan.missingCouriers, ["مجهول"]);
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.candidates[0].courierId, "");
});

test("a known courier is never reported as missing", () => {
  const plan = importer.planImport([row()], roster, {
    createMissingCouriers: true,
  });
  assert.deepEqual(plan.missingCouriers, []);
});

test("a bad row does not hide missing couriers from other valid rows", () => {
  const plan = importer.planImport(
    [
      row({ order_id: "ORD-1", delivery_partner: "" }),
      row({ order_id: "ORD-2", delivery_partner: "مجهول" }),
    ],
    roster,
  );
  assert.equal(plan.issues.length, 2);
  assert.deepEqual(plan.missingCouriers, ["مجهول"]);
});

test("an unknown payment method is rejected", () => {
  const plan = importer.planImport(
    [row({ payment_method: "bitcoin" })],
    roster,
  );
  assert.equal(plan.candidates.length, 0);
  assert.match(plan.issues[0].message, /طريقة الدفع/);
});

test("Arabic and English payment labels both resolve", () => {
  assert.equal(importer.parsePaymentMethod("الدفع عند الاستلام"), "COD");
  assert.equal(importer.parsePaymentMethod("online"), "ONLINE");
  assert.equal(importer.parsePaymentMethod("بطاقة"), "ONLINE");
});

test("a missing total is rejected rather than posted as zero", () => {
  const plan = importer.planImport([row({ total: "" })], roster);
  assert.equal(plan.candidates.length, 0);
  assert.match(plan.issues[0].message, /إجمالي الطلب/);
});

test("amounts tolerate Arabic digits and separators", () => {
  const plan = importer.planImport(
    [row({ total: "١٬٢٥٠", courier_fee: "٢٥" })],
    roster,
  );
  assert.equal(plan.candidates[0].orderValue, 1250);
  assert.equal(plan.candidates[0].deliveryFee, 25);
});

test("a duplicate order id keeps the first occurrence", () => {
  const plan = importer.planImport(
    [row(), row({ total: "999" })],
    roster,
  );
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.duplicates.length, 1);
});

test("a missing date is reported, not stamped with import time", () => {
  const plan = importer.planImport([row({ date: "" })], roster);
  assert.equal(plan.candidates.length, 0);
  assert.match(plan.issues[0].message, /تاريخ الطلب/);
});

test("alternate headers from the PO export are accepted", () => {
  const plan = importer.planImport(
    [
      {
        orderNumber: "ORD-9",
        merchant_name: "كافيه روما",
        courierName: "محمد علي",
        paymentMethod: "ONLINE",
        orderValue: "1200",
        delivery_fee: "30",
        occurred_at: "11/11/2026",
      },
    ],
    roster,
  );
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.candidates[0].paymentMethod, "ONLINE");
  assert.equal(plan.candidates[0].occurredAt, "2026-11-10T22:00:00.000Z");
});

test("the data line number accounts for the header row", () => {
  const plan = importer.planImport(
    [row(), row({ order_id: "ORD-2", vendor: "x" })],
    roster,
  );
  assert.equal(plan.issues[0].line, 3);
});

/**
 * Settlement-driven rows carry the real COD money terms. These tests pin the
 * recomputed totals and the signed platform position, which must never be
 * zero-clamped.
 */

function settlementRow(overrides = {}) {
  return {
    order_id: "COD-1",
    vendor: "مطعم النور",
    delivery_partner: "أحمد سيد",
    payment_method: "COD",
    subtotal: "1996.99",
    discount_amount: "257.00",
    shipping_cost: "171.00",
    courier_fee: "63.00",
    cod_collected_total: "1910.99",
    date: "2026-11-11",
    ...overrides,
  };
}

test("a settlement row recomputes the total and the signed platform net", () => {
  const plan = importer.planImport([settlementRow()], roster);
  assert.equal(plan.candidates.length, 1);
  const c = plan.candidates[0];
  assert.equal(c.settlementDriven, true);
  assert.equal(c.orderValue, 1996.99);
  assert.equal(c.deliveryFee, 171);
  assert.equal(c.courierFee, 63);
  assert.equal(c.expectedTotal, 1910.99);
  assert.equal(c.amountDue, 1910.99);
  assert.equal(c.codCollected, 1910.99);
  assert.equal(c.netDuePlatform, -149);
  assert.equal(c.courierRemittance, 1847.99);
});

test("the platform net is signed, never clamped to zero", () => {
  const plan = importer.planImport(
    [settlementRow({ subtotal: "100", discount_amount: "0", shipping_cost: "0", courier_fee: "200", cod_collected_total: "100" })],
    roster,
  );
  assert.equal(plan.candidates[0].netDuePlatform, -200);
});

test("a supplied cod_amount_due_platform is ignored in favour of the recomputed due", () => {
  const plan = importer.planImport(
    [settlementRow({ cod_amount_due_platform: "999999" })],
    roster,
  );
  assert.equal(plan.candidates[0].amountDue, 1910.99);
});

test("delivered_at wins when present and falls back to the order date otherwise", () => {
  const withDelivery = importer.planImport(
    [settlementRow({ delivered_at: "2026-11-13" })],
    roster,
  );
  assert.equal(withDelivery.candidates[0].deliveredAt, "2026-11-12T22:00:00.000Z");
  const withoutDelivery = importer.planImport([settlementRow()], roster);
  assert.equal(withoutDelivery.candidates[0].deliveredAt, "2026-11-10T22:00:00.000Z");
});

test("the real Cairo delivery time is kept, never truncated to a date", () => {
  const plan = importer.planImport(
    [settlementRow({ delivered_at: "2026-11-22 20:14:50" })],
    roster,
  );
  const candidate = plan.candidates[0];
  /* Cairo is UTC+2 in November, so 20:14:50 local is the exact same operating
   * day and must not fall back to midnight UTC (02:00 Cairo). */
  assert.equal(candidate.occurredAt, "2026-11-22T18:14:50.000Z");
  assert.equal(candidate.deliveredAt, "2026-11-22T18:14:50.000Z");
});

test("an evening and an early-afternoon delivery keep distinct business days", () => {
  const evening = importer.planImport(
    [settlementRow({ delivered_at: "2026-11-22 20:14:50" })],
    roster,
  );
  const afternoon = importer.planImport(
    [settlementRow({ delivered_at: "2026-11-22 13:53:00" })],
    roster,
  );
  assert.equal(evening.candidates[0].occurredAt, "2026-11-22T18:14:50.000Z");
  assert.equal(afternoon.candidates[0].occurredAt, "2026-11-22T11:53:00.000Z");
});

test("camelCase settlement headers are accepted", () => {
  const plan = importer.planImport(
    [
      {
        orderId: "COD-2",
        merchant: "كافيه روما",
        courier: "محمد علي",
        paymentMethod: "COD",
        subtotal: "500",
        discountAmount: "50",
        shippingCost: "20",
        courierFee: "10",
        codCollectedTotal: "470",
        date: "2026-11-11",
      },
    ],
    roster,
  );
  const c = plan.candidates[0];
  assert.equal(c.settlementDriven, true);
  assert.equal(c.expectedTotal, 470);
  assert.equal(c.netDuePlatform, 470 - 500 - 10);
});

test("a legacy row without settlement columns is not settlement-driven", () => {
  const plan = importer.planImport([row()], roster);
  assert.equal(plan.candidates[0].settlementDriven, false);
  assert.equal(plan.candidates[0].netDuePlatform, 0);
});

test("coupon_code is captured from the order export when present", () => {
  const withCode = importer.planImport([row({ coupon_code: "kanjo" })], roster);
  assert.equal(withCode.candidates[0].couponCode, "KANJO");
  const withoutCode = importer.planImport([row()], roster);
  assert.equal(withoutCode.candidates[0].couponCode, "");
});

/**
 * Per-courier resolution: an unrecognised name is either created or renamed to
 * an existing courier. These pin the remap so a dashboard name change never
 * creates a duplicate account, and the row-count the preview cards display.
 */

test("unknown couriers are reported with their row counts", () => {
  const plan = importer.planImport(
    [
      row({ order_id: "ORD-1", delivery_partner: "عبد الرحمن الحلبي" }),
      row({ order_id: "ORD-2", delivery_partner: "عبد الرحمن الحلبي" }),
    ],
    roster,
  );
  assert.deepEqual(plan.unknownCouriers, [
    { name: "عبد الرحمن الحلبي", rows: 2 },
  ]);
});

test("a create resolution keeps the rows as candidates and reports the name for creation", () => {
  const plan = importer.planImport(
    [row({ delivery_partner: "عبد الرحمن الحلبي" })],
    roster,
    {
      courierResolutions: {
        "عبد الرحمن الحلبي": { action: "create", profit: 150 },
      },
    },
  );
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.candidates[0].courierId, "");
  assert.deepEqual(plan.missingCouriers, ["عبد الرحمن الحلبي"]);
  assert.equal(plan.issues.length, 0);
});

test("a rename resolution remaps the name to the existing courier and never creates it", () => {
  const plan = importer.planImport(
    [row({ delivery_partner: "عبد الرحمن الحلبي" })],
    roster,
    {
      courierResolutions: {
        "عبد الرحمن الحلبي": { action: "rename", courierId: "c-2" },
      },
    },
  );
  assert.equal(plan.candidates.length, 1);
  assert.equal(plan.candidates[0].courierId, "c-2");
  assert.deepEqual(plan.missingCouriers, []);
  assert.equal(plan.issues.length, 0);
});

test("an unresolved unknown courier stays excluded from the write set", () => {
  const plan = importer.planImport(
    [row({ delivery_partner: "عبد الرحمن الحلبي" })],
    roster,
  );
  assert.equal(plan.candidates.length, 0);
  assert.equal(plan.issues.length, 1);
  assert.deepEqual(plan.unknownCouriers, [
    { name: "عبد الرحمن الحلبي", rows: 1 },
  ]);
});

test("Arabic spelling and spacing variants resolve to the same parties", () => {
  const variants = [
    row({ vendor: "مطعم   النور", delivery_partner: "احمد سيد" }),
    row({ order_id: "ORD-2", vendor: "مطعم النور", delivery_partner: "احمد  سيد" }),
  ];
  const plan = importer.planImport(variants, roster);
  assert.equal(plan.issues.length, 0);
  assert.equal(plan.candidates.length, 2);
  assert.equal(plan.candidates[0].merchantId, "m-1");
  assert.equal(plan.candidates[0].courierId, "c-1");
  assert.equal(plan.candidates[1].merchantId, "m-1");
  assert.equal(plan.candidates[1].courierId, "c-1");
});
