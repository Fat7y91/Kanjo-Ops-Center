import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const plans = loadTsModule(
  path.join(projectRoot, "src/lib/couriers/profit-plans.ts"),
);

/**
 * Production pricing contracts for the two seeded plans. These assertions pin
 * the exact numbers the payroll team agreed to, so a refactor cannot silently
 * change what a courier is paid.
 */

const ASSASIYIN = {
  id: "plan-assasiyin",
  name: "الأساسيين",
  isActive: true,
  targetPeriod: "daily",
  targetOrderCount: 15,
  dailyStipend: 165,
  minDailyOrdersForStipend: 1,
};

const ASSASIYIN_RULES = [
  {
    id: "rule-desouk-kubra",
    priority: 1,
    zoneName: "دسوق الكبرى",
    isActive: false,
    calcMethod: "base_plus_km",
    countsTowardTarget: true,
    sameAfterTarget: true,
    beforeBaseAmount: 0,
    beforePerKmRate: 10,
    afterBaseAmount: 0,
    afterPerKmRate: 10,
  },
  {
    id: "rule-desouk-2",
    priority: 2,
    zoneName: "دسوق - نطاق 2",
    isActive: true,
    calcMethod: "base_plus_km",
    countsTowardTarget: true,
    sameAfterTarget: true,
    beforeBaseAmount: 0,
    beforePerKmRate: 10,
    afterBaseAmount: 0,
    afterPerKmRate: 10,
  },
  {
    id: "rule-catch-all",
    priority: 3,
    zoneName: "باقي المناطق",
    isActive: true,
    calcMethod: "flat_per_order",
    countsTowardTarget: true,
    sameAfterTarget: false,
    beforeBaseAmount: 7,
    beforePerKmRate: 0,
    afterBaseAmount: 15,
    afterPerKmRate: 0,
  },
];

const FREELANCE = {
  id: "plan-freelance",
  name: "الفريلانس",
  isActive: true,
  targetPeriod: "daily",
  targetOrderCount: 0,
  dailyStipend: 0,
  minDailyOrdersForStipend: 1,
};

const FREELANCE_RULES = [
  {
    id: "free-desouk",
    priority: 1,
    zoneName: "دسوق",
    isActive: true,
    calcMethod: "flat_per_order",
    countsTowardTarget: true,
    sameAfterTarget: true,
    beforeBaseAmount: 14,
    beforePerKmRate: 0,
    afterBaseAmount: 14,
    afterPerKmRate: 0,
  },
  {
    id: "free-desouk-2",
    priority: 2,
    zoneName: "دسوق - نطاق 2",
    isActive: true,
    calcMethod: "base_plus_km",
    countsTowardTarget: true,
    sameAfterTarget: true,
    beforeBaseAmount: 0,
    beforePerKmRate: 8,
    afterBaseAmount: 0,
    afterPerKmRate: 8,
  },
  {
    id: "free-catch-all",
    priority: 3,
    zoneName: "باقي المناطق",
    isActive: true,
    calcMethod: "flat_per_order",
    countsTowardTarget: true,
    sameAfterTarget: true,
    beforeBaseAmount: 0,
    beforePerKmRate: 0,
    afterBaseAmount: 0,
    afterPerKmRate: 0,
  },
];

function orders(count, day = "2026-12-01", extra = {}) {
  return Array.from({ length: count }, (_, index) => ({
    orderId: `order-${index + 1}`,
    deliveredAt: `${day}T${String(8 + Math.floor(index / 4)).padStart(2, "0")}:${
      String((index % 4) * 10).padStart(2, "0")
    }:00Z`,
    ...extra,
  }));
}

test("الأساسيين: orders 1-15 pay 7, order 16 pays 15", () => {
  const result = plans.calculateCourierPlanPay({
    plan: ASSASIYIN,
    rules: ASSASIYIN_RULES,
    orders: orders(16),
  });

  const before = result.orders.filter((order) => order.tier === "before");
  const after = result.orders.filter((order) => order.tier === "after");

  assert.equal(before.length, 15);
  assert.equal(after.length, 1);
  assert.equal(before.every((order) => order.amount === 7), true);
  assert.equal(after[0].amount, 15);
  assert.equal(result.orderEarnings, 15 * 7 + 15);
});

test("الأساسيين: a day with at least one order earns the 165 stipend", () => {
  const result = plans.calculateCourierPlanPay({
    plan: ASSASIYIN,
    rules: ASSASIYIN_RULES,
    orders: orders(16),
  });

  assert.equal(result.stipendTotal, 165);
  assert.equal(result.days.length, 1);
  assert.equal(result.days[0].qualifyingOrders, 16);
  assert.equal(result.days[0].stipend, 165);
  assert.equal(result.total, 15 * 7 + 15 + 165);
});

test("الأساسيين: a day with no orders earns no stipend", () => {
  const result = plans.calculateCourierPlanPay({
    plan: ASSASIYIN,
    rules: ASSASIYIN_RULES,
    orders: [],
  });

  assert.equal(result.orderEarnings, 0);
  assert.equal(result.stipendTotal, 0);
  assert.equal(result.total, 0);
  assert.equal(result.days.length, 0);
});

test("الأساسيين: the stipend posts once per Cairo day", () => {
  const result = plans.calculateCourierPlanPay({
    plan: ASSASIYIN,
    rules: ASSASIYIN_RULES,
    orders: [...orders(2, "2026-12-01"), ...orders(2, "2026-12-02")],
  });

  assert.equal(result.days.length, 2);
  assert.equal(result.days[0].stipend, 165);
  assert.equal(result.days[1].stipend, 165);
  assert.equal(result.stipendTotal, 330);
});

test("الفريلانس: 14 EGP flat per Desouk order with no stipend", () => {
  const result = plans.calculateCourierPlanPay({
    plan: FREELANCE,
    rules: FREELANCE_RULES,
    orders: orders(3, "2026-12-01", { zoneName: "دسوق" }),
  });

  assert.equal(result.orders.every((order) => order.amount === 14), true);
  assert.equal(result.orderEarnings, 42);
  assert.equal(result.stipendTotal, 0);
  assert.equal(result.total, 42);
});

test("الفريلانس: a distance rule keeps the higher CSV fee", () => {
  const cheap = plans.calculateCourierPlanPay({
    plan: FREELANCE,
    rules: FREELANCE_RULES,
    orders: [
      {
        orderId: "z1",
        deliveredAt: "2026-12-01T10:00:00Z",
        zoneName: "دسوق - نطاق 2",
        distanceKm: 3,
      },
    ],
  });
  assert.equal(cheap.orders[0].amount, 24);

  const higherCsv = plans.calculateCourierPlanPay({
    plan: FREELANCE,
    rules: FREELANCE_RULES,
    orders: [
      {
        orderId: "z2",
        deliveredAt: "2026-12-01T10:00:00Z",
        zoneName: "دسوق - نطاق 2",
        distanceKm: 0,
        csvCourierFee: 10,
      },
    ],
  });
  assert.equal(higherCsv.orders[0].amount, 10);
});

test("an order without a rule falls back to the CSV courier fee", () => {
  const result = plans.calculateCourierPlanPay({
    plan: FREELANCE,
    rules: [],
    orders: [
      {
        orderId: "csv-1",
        deliveredAt: "2026-12-01T10:00:00Z",
        csvCourierFee: 7,
      },
    ],
  });

  assert.equal(result.orders[0].calcMethod, "csv_fee");
  assert.equal(result.orders[0].amount, 7);
  assert.equal(result.stipendTotal, 0);
});

test("a monthly plan keeps counting the target across the month", () => {
  const monthly = { ...ASSASIYIN, targetPeriod: "monthly" };
  const result = plans.calculateCourierPlanPay({
    plan: monthly,
    rules: ASSASIYIN_RULES,
    orders: [
      ...orders(10, "2026-12-01"),
      ...orders(10, "2026-12-02"),
    ],
  });

  const after = result.orders.filter((order) => order.tier === "after");
  assert.equal(after.length, 5);
  assert.equal(result.orders.filter((order) => order.tier === "before").length, 15);
});
