import type {
  CourierProfitPlanConfig,
  CourierPlanZoneRule,
  ProfitPlanInput,
  ProfitPlanRuleInput,
} from "./profit-plans-contract";

/**
 * Row shapes and mappers for the profit-plan tables.
 *
 * PostgREST returns numeric columns as JSON numbers or strings depending on the
 * column type, so every amount passes through `money()` exactly once before it
 * reaches the calculator.
 */

export type PlanRow = {
  id: string;
  name: string;
  is_active: boolean;
  target_period: CourierProfitPlanConfig["targetPeriod"];
  target_order_count: number | string;
  daily_stipend: number | string;
  min_daily_orders_for_stipend: number | string;
  created_at: string;
  updated_at: string;
};

export type RuleRow = {
  id: string;
  priority: number | string;
  zone_name: string;
  is_active: boolean;
  calc_method: CourierPlanZoneRule["calcMethod"];
  counts_toward_target: boolean;
  same_after_target: boolean;
  before_base_amount: number | string;
  before_per_km_rate: number | string;
  after_base_amount: number | string;
  after_per_km_rate: number | string;
};

export type LinkRow = {
  id: string;
  display_name: string;
  profit_plan_id: string | null;
  active: boolean;
};

export const PLAN_COLUMNS =
  "id,name,is_active,target_period,target_order_count,daily_stipend,min_daily_orders_for_stipend,created_at,updated_at";

export const RULE_COLUMNS =
  "id,priority,zone_name,is_active,calc_method,counts_toward_target,same_after_target,before_base_amount,before_per_km_rate,after_base_amount,after_per_km_rate";

function money(value: number | string | null | undefined): number {
  return Number(value ?? 0);
}

export function toConfig(row: PlanRow): CourierProfitPlanConfig {
  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active,
    targetPeriod: row.target_period,
    targetOrderCount: money(row.target_order_count),
    dailyStipend: money(row.daily_stipend),
    minDailyOrdersForStipend: money(row.min_daily_orders_for_stipend),
  };
}

export function toRule(row: RuleRow): CourierPlanZoneRule {
  return {
    id: row.id,
    priority: money(row.priority),
    zoneName: row.zone_name,
    isActive: row.is_active,
    calcMethod: row.calc_method,
    countsTowardTarget: row.counts_toward_target,
    sameAfterTarget: row.same_after_target,
    beforeBaseAmount: money(row.before_base_amount),
    beforePerKmRate: money(row.before_per_km_rate),
    afterBaseAmount: money(row.after_base_amount),
    afterPerKmRate: money(row.after_per_km_rate),
  };
}

export function ruleRow(rule: ProfitPlanRuleInput) {
  return {
    priority: rule.priority,
    zone_name: rule.zoneName.trim(),
    is_active: rule.isActive,
    calc_method: rule.calcMethod,
    counts_toward_target: rule.countsTowardTarget,
    same_after_target: rule.sameAfterTarget,
    before_base_amount: rule.beforeBaseAmount,
    before_per_km_rate: rule.beforePerKmRate,
    after_base_amount: rule.afterBaseAmount,
    after_per_km_rate: rule.afterPerKmRate,
  };
}

export function headerRow(input: ProfitPlanInput) {
  return {
    name: input.name.trim(),
    is_active: input.isActive,
    target_period: input.targetPeriod,
    target_order_count: input.targetOrderCount,
    daily_stipend: input.dailyStipend,
    min_daily_orders_for_stipend: input.minDailyOrdersForStipend,
  };
}
