import { z } from "zod";

import { CouriersError } from "./errors";
import type {
  ProfitPlanInput,
  ProfitPlansPayload,
  ProfitPlanView,
} from "./profit-plans-contract";
import {
  assignCourierPlan,
  deleteProfitPlan,
  listCourierPlanLinks,
  listProfitPlans,
  saveProfitPlan,
} from "./profit-plans-repository";

/**
 * Validation + orchestration for courier profit plans.
 *
 * The API never trusts a rendered preview: every rule and amount is re-checked
 * here before it reaches the repository, and a duplicate zone rule is rejected
 * so the import engine's "first match wins" rule stays unambiguous.
 */

const money = z
  .number({ invalid_type_error: "قيمة مالية غير صالحة." })
  .finite()
  .min(0, "لا يمكن أن تكون القيمة سالبة.")
  .max(1_000_000, "القيمة أكبر من الحد المسموح.")
  .refine((value) => Math.round(value * 100) === Number((value * 100).toFixed(0)), {
    message: "القيمة المالية يجب ألا تتجاوز قرشين عشريين.",
  });

const ruleSchema = z.object({
  priority: z.number().int().min(0).max(9999),
  zoneName: z
    .string()
    .trim()
    .min(1, "اسم المنطقة مطلوب.")
    .max(80, "اسم المنطقة طويل جدًا."),
  isActive: z.boolean(),
  calcMethod: z.enum(["flat_per_order", "base_plus_km"]),
  countsTowardTarget: z.boolean(),
  sameAfterTarget: z.boolean(),
  beforeBaseAmount: money,
  beforePerKmRate: money,
  afterBaseAmount: money,
  afterPerKmRate: money,
});

const planSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "اسم الخطة مطلوب.")
      .max(120, "اسم الخطة طويل جدًا."),
    isActive: z.boolean(),
    targetPeriod: z.enum(["daily", "monthly"]),
    targetOrderCount: z.number().int().min(0).max(100_000),
    dailyStipend: money,
    minDailyOrdersForStipend: z.number().int().min(0).max(10_000),
    rules: z.array(ruleSchema).max(200, "عدد المناطق أكبر من الحد المسموح."),
  })
  .superRefine((plan, ctx) => {
    const seen = new Set<string>();
    plan.rules.forEach((rule, index) => {
      const key = normalizeZone(rule.zoneName);
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `المنطقة "${rule.zoneName}" مكرّرة.`,
          path: ["rules", index, "zoneName"],
        });
      }
      seen.add(key);
    });
  });

function normalizeZone(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseProfitPlanInput(raw: unknown): ProfitPlanInput {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new CouriersError(
      "invalid_plan",
      first?.message ?? "بيانات الخطة غير صالحة.",
      422,
    );
  }
  return parsed.data;
}

export async function listProfitPlansPayload(): Promise<ProfitPlansPayload> {
  const [plans, couriers] = await Promise.all([
    listProfitPlans(),
    listCourierPlanLinks(),
  ]);
  return { plans, couriers };
}

export async function createProfitPlan(raw: unknown): Promise<ProfitPlanView> {
  return saveProfitPlan(parseProfitPlanInput(raw));
}

export async function updateProfitPlan(
  id: string,
  raw: unknown,
): Promise<ProfitPlanView> {
  return saveProfitPlan(parseProfitPlanInput(raw), id);
}

export async function removeProfitPlan(id: string): Promise<void> {
  await deleteProfitPlan(id);
}

export async function reassignCourierPlan(
  courierId: string,
  planId: string | null,
): Promise<void> {
  const normalized = courierId?.trim();
  if (!normalized) {
    throw new CouriersError("invalid_courier", "المندوب غير محدد.", 422);
  }
  await assignCourierPlan(normalized, planId ? planId.trim() : null);
}
