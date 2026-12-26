import type {
  CourierProfitPlanConfig,
  CourierPlanZoneRule,
  PlanCalcMethod,
  PlanTargetPeriod,
} from "./profit-plans";

/**
 * Server/UI contract for courier profit plans.
 *
 * Kept apart from the pure calculator so the engine stays a small arithmetic
 * module, while the API, repository and client share one description of a plan
 * as it is read and edited.
 */

export type {
  CourierProfitPlanConfig,
  CourierPlanZoneRule,
  PlanCalcMethod,
  PlanTargetPeriod,
} from "./profit-plans";

/** A plan as the UI reads it: header, rules and assigned partners. */
export type ProfitPlanView = CourierProfitPlanConfig & {
  createdAt: string;
  updatedAt: string;
  rules: CourierPlanZoneRule[];
  couriers: { id: string; displayName: string }[];
};

/** A partner link used for one-click plan reassignment. */
export type CourierPlanLink = {
  id: string;
  displayName: string;
  profitPlanId: string | null;
  active: boolean;
};

export type ProfitPlansPayload = {
  plans: ProfitPlanView[];
  couriers: CourierPlanLink[];
};

/** Editable rule payload (no id: the server rebuilds the rule set). */
export type ProfitPlanRuleInput = {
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

export type ProfitPlanInput = {
  name: string;
  isActive: boolean;
  targetPeriod: PlanTargetPeriod;
  targetOrderCount: number;
  dailyStipend: number;
  minDailyOrdersForStipend: number;
  rules: ProfitPlanRuleInput[];
};
