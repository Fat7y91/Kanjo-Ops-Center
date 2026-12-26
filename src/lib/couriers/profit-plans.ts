import { cairoDay } from "./tiered-pay";

/**
 * Pure courier profit-plan calculator (`خطط الأرباح`).
 *
 * A plan prices each delivered order from its zone rule, paying the
 * `before_*` rate for orders up to the target and the `after_*` rate for the
 * rest. A daily stipend is added once per qualifying Cairo day. The module is
 * side-effect free: the CSV import, the roster and the tests all read the same
 * arithmetic, and no rate is ever trusted from a rendered preview.
 *
 * Money is expressed in major units (EGP/SAR). Rates are rounded to two
 * decimals at the end so a re-run cannot drift by a piastre.
 */
export type PlanTargetPeriod = "daily" | "monthly";
export type PlanCalcMethod = "flat_per_order" | "base_plus_km";

export const PLAN_CATCH_ALL_ZONE = "باقي المناطق";

export const PLAN_TARGET_PERIOD_LABEL: Record<PlanTargetPeriod, string> = {
  daily: "يومي",
  monthly: "شهري",
};

export const PLAN_CALC_METHOD_LABEL: Record<PlanCalcMethod, string> = {
  flat_per_order: "مبلغ ثابت لكل طلب",
  base_plus_km: "أساسي + سعر الكيلومتر",
};

/** A plan's pricing header, mirroring `app.courier_profit_plans`. */
export type CourierProfitPlanConfig = {
  id: string;
  name: string;
  isActive: boolean;
  targetPeriod: PlanTargetPeriod;
  targetOrderCount: number;
  dailyStipend: number;
  minDailyOrdersForStipend: number;
};

/** One zone pricing rule, mirroring `app.courier_plan_zone_rules`. */
export type CourierPlanZoneRule = {
  id: string;
  priority: number;
  zoneName: string;
  isActive: boolean;
  calcMethod: PlanCalcMethod;
  countsTowardTarget: boolean;
  sameAfterTarget: boolean;
  beforeBaseAmount: number;
  beforePerKmRate: number;
  afterBaseAmount: number;
  afterPerKmRate: number;
};

/** The order facts the engine needs. `deliveredAt` is a Cairo-resolvable stamp. */
export type PlanOrder = {
  orderId: string;
  courierId?: string | null;
  deliveredAt: string;
  zoneName?: string | null;
  distanceKm?: number | null;
  /** CSV `courier_fee`; preserved when a distance rate would pay less. */
  csvCourierFee?: number | null;
};

export type PlanOrderEarning = {
  orderId: string;
  courierId: string | null;
  day: string;
  period: string;
  zoneName: string;
  calcMethod: PlanCalcMethod | "csv_fee";
  countedTowardTarget: boolean;
  tier: "before" | "after";
  amount: number;
  csvCourierFee: number;
};

export type PlanDayEarning = {
  day: string;
  deliveredOrders: number;
  qualifyingOrders: number;
  stipend: number;
  orderEarnings: number;
  total: number;
  orders: PlanOrderEarning[];
};

export type PlanPayResult = {
  planName: string;
  orderEarnings: number;
  stipendTotal: number;
  total: number;
  orders: PlanOrderEarning[];
  days: PlanDayEarning[];
};

type NormalisedOrder = PlanOrder & { at: number; index: number; day: string };

const normaliseZone = (value: string | null | undefined): string =>
  (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ar");

const round2 = (value: number): number => Math.round(value * 100) / 100;

const byPriority = (left: CourierPlanZoneRule, right: CourierPlanZoneRule) =>
  left.priority - right.priority;

/**
 * Picks the active rule for an order: an exact zone match wins, otherwise the
 * `باقي المناطق` catch-all. Returns null when the plan carries no usable rule,
 * so the caller can fall back to the CSV fee.
 */
export function resolveZoneRule(
  rules: readonly CourierPlanZoneRule[],
  zoneName: string | null | undefined,
): CourierPlanZoneRule | null {
  const active = rules.filter((rule) => rule.isActive);
  const wanted = normaliseZone(zoneName);

  if (wanted !== "") {
    const exact = active
      .filter((rule) => normaliseZone(rule.zoneName) === wanted)
      .sort(byPriority)[0];
    if (exact) return exact;
  }

  const catchAll = active
    .filter(
      (rule) => normaliseZone(rule.zoneName) === normaliseZone(PLAN_CATCH_ALL_ZONE),
    )
    .sort(byPriority)[0];
  return catchAll ?? null;
}

/** The distance-aware amount for a rule, preserving a higher CSV fee. */
export function zoneRuleAmount(
  rule: CourierPlanZoneRule,
  tier: "before" | "after",
  distanceKm: number | null | undefined,
  csvCourierFee: number | null | undefined,
): number {
  const base = tier === "after" ? rule.afterBaseAmount : rule.beforeBaseAmount;
  const perKm =
    tier === "after" ? rule.afterPerKmRate : rule.beforePerKmRate;
  const csv =
    typeof csvCourierFee === "number" && Number.isFinite(csvCourierFee)
      ? csvCourierFee
      : 0;

  if (rule.calcMethod === "base_plus_km") {
    const distance =
      typeof distanceKm === "number" && Number.isFinite(distanceKm)
        ? Math.max(0, distanceKm)
        : 0;
    return round2(Math.max(base + perKm * distance, csv));
  }

  return round2(Math.max(0, base));
}

export function calculateCourierPlanPay(args: {
  plan: CourierProfitPlanConfig;
  rules: readonly CourierPlanZoneRule[];
  orders: readonly PlanOrder[];
  /** Per-courier override of the plan's minimum daily orders for the stipend. */
  minDailyOrdersOverride?: number | null;
}): PlanPayResult {
  const { plan, rules } = args;

  const ordered: NormalisedOrder[] = args.orders
    .map((order, index) => {
      const parsed = Date.parse(order.deliveredAt);
      return {
        ...order,
        at: Number.isFinite(parsed) ? parsed : 0,
        index,
        day: cairoDay(order.deliveredAt),
      };
    })
    .sort((left, right) =>
      left.at !== right.at ? left.at - right.at : left.index - right.index,
    );

  /* Only counting orders advance the period target, so a bonus order cannot
   * skip the paid tier of the orders that do. */
  const periodCounts = new Map<string, number>();
  const earnings: PlanOrderEarning[] = [];

  for (const order of ordered) {
    const period =
      plan.targetPeriod === "monthly"
        ? order.day.slice(0, 7)
        : order.day;
    const csv =
      typeof order.csvCourierFee === "number" &&
      Number.isFinite(order.csvCourierFee)
        ? order.csvCourierFee
        : 0;
    const rule = resolveZoneRule(rules, order.zoneName);

    if (!rule) {
      earnings.push({
        orderId: order.orderId,
        courierId: order.courierId ?? null,
        day: order.day,
        period,
        zoneName: order.zoneName?.trim() || "CSV",
        calcMethod: "csv_fee",
        countedTowardTarget: false,
        tier: "before",
        amount: round2(Math.max(0, csv)),
        csvCourierFee: round2(csv),
      });
      continue;
    }

    const counted = rule.countsTowardTarget;
    let tier: "before" | "after" = "before";

    if (
      counted &&
      plan.targetOrderCount > 0 &&
      !rule.sameAfterTarget
    ) {
      const nextIndex = (periodCounts.get(period) ?? 0) + 1;
      tier = nextIndex > plan.targetOrderCount ? "after" : "before";
    }

    if (counted) {
      periodCounts.set(period, (periodCounts.get(period) ?? 0) + 1);
    }

    earnings.push({
      orderId: order.orderId,
      courierId: order.courierId ?? null,
      day: order.day,
      period,
      zoneName: rule.zoneName,
      calcMethod: rule.calcMethod,
      countedTowardTarget: counted,
      tier,
      amount: zoneRuleAmount(rule, tier, order.distanceKm, csv),
      csvCourierFee: round2(csv),
    });
  }

  const byDay = new Map<string, PlanOrderEarning[]>();
  for (const earning of earnings) {
    const bucket = byDay.get(earning.day);
    if (bucket) bucket.push(earning);
    else byDay.set(earning.day, [earning]);
  }

  const minDaily =
    typeof args.minDailyOrdersOverride === "number"
      ? args.minDailyOrdersOverride
      : plan.minDailyOrdersForStipend;

  const days: PlanDayEarning[] = [...byDay.entries()]
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([day, dayOrders]) => {
      const qualifyingOrders = dayOrders.filter(
        (order) => order.countedTowardTarget,
      ).length;
      const orderEarnings = round2(
        dayOrders.reduce((total, order) => total + order.amount, 0),
      );
      const stipend =
        plan.dailyStipend > 0 && qualifyingOrders >= Math.max(0, minDaily)
          ? round2(plan.dailyStipend)
          : 0;

      return {
        day,
        deliveredOrders: dayOrders.length,
        qualifyingOrders,
        stipend,
        orderEarnings,
        total: round2(orderEarnings + stipend),
        orders: dayOrders,
      };
    });

  const orderEarnings = round2(
    earnings.reduce((total, order) => total + order.amount, 0),
  );
  const stipendTotal = round2(
    days.reduce((total, day) => total + day.stipend, 0),
  );

  return {
    planName: plan.name,
    orderEarnings,
    stipendTotal,
    total: round2(orderEarnings + stipendTotal),
    orders: earnings,
    days,
  };
}
