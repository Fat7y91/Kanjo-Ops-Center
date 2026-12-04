import "server-only";

import { hasSupabaseConfig } from "@/lib/db/supabase/config";
import { isMissingSchemaObject } from "@/lib/db/supabase/errors";
import { getSupabaseServerClient } from "@/lib/db/supabase/server";

import { CouriersError } from "./errors";
import type {
  CourierPlanLink,
  ProfitPlanInput,
  ProfitPlanView,
} from "./profit-plans-contract";
import {
  headerRow,
  PLAN_COLUMNS,
  RULE_COLUMNS,
  ruleRow,
  toConfig,
  toRule,
  type LinkRow,
  type PlanRow,
  type RuleRow,
} from "./profit-plans-rows";

/**
 * Tier 4 repository for courier profit plans (`خطط الأرباح`).
 *
 * A plan is a priced header plus an ordered set of zone rules; assignment lives
 * on the courier row. Reads degrade to an empty result while the migration is
 * still rolling out, but writes surface a clear error instead of silently
 * dropping data.
 */

export function isProfitPlansDatabaseConfigured(): boolean {
  return hasSupabaseConfig();
}

function toPlanView(
  row: PlanRow,
  rules: RuleRow[],
  links: LinkRow[],
): ProfitPlanView {
  return {
    ...toConfig(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rules: rules.map(toRule).sort((a, b) => a.priority - b.priority),
    couriers: links.map((link) => ({
      id: link.id,
      displayName: link.display_name,
    })),
  };
}

async function loadAll(): Promise<{
  plans: PlanRow[];
  rules: (RuleRow & { plan_id: string })[];
  links: LinkRow[];
} | null> {
  const client = getSupabaseServerClient();

  const [plans, rules, links] = await Promise.all([
    client
      .schema("app")
      .from("courier_profit_plans")
      .select(PLAN_COLUMNS)
      .order("name", { ascending: true }),
    client
      .schema("app")
      .from("courier_plan_zone_rules")
      .select(`plan_id,${RULE_COLUMNS}`)
      .order("priority", { ascending: true }),
    client
      .schema("app")
      .from("couriers")
      .select("id,display_name,profit_plan_id,active")
      .order("display_name", { ascending: true }),
  ]);

  if (plans.error) {
    if (isMissingSchemaObject(plans.error)) return null;
    throw new CouriersError("plans_read_failed", plans.error.message, 500);
  }
  if (rules.error && !isMissingSchemaObject(rules.error)) {
    throw new CouriersError("plan_rules_read_failed", rules.error.message, 500);
  }
  if (links.error && !isMissingSchemaObject(links.error)) {
    throw new CouriersError("plan_links_read_failed", links.error.message, 500);
  }

  return {
    plans: (plans.data ?? []) as unknown as PlanRow[],
    rules: rules.error
      ? []
      : ((rules.data ?? []) as unknown as (RuleRow & { plan_id: string })[]),
    links: links.error ? [] : ((links.data ?? []) as unknown as LinkRow[]),
  };
}

export async function listProfitPlans(): Promise<ProfitPlanView[]> {
  const all = await loadAll();
  if (!all) return [];
  return all.plans.map((plan) =>
    toPlanView(
      plan,
      all.rules.filter((rule) => rule.plan_id === plan.id),
      all.links.filter((link) => link.profit_plan_id === plan.id),
    ),
  );
}

export async function listCourierPlanLinks(): Promise<CourierPlanLink[]> {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .schema("app")
    .from("couriers")
    .select("id,display_name,profit_plan_id,active")
    .order("display_name", { ascending: true });

  if (error) {
    if (isMissingSchemaObject(error)) return [];
    throw new CouriersError("plan_links_read_failed", error.message, 500);
  }

  return ((data ?? []) as unknown as LinkRow[]).map((link) => ({
    id: link.id,
    displayName: link.display_name?.trim() || "مندوب",
    profitPlanId: link.profit_plan_id,
    active: link.active,
  }));
}

export async function findProfitPlan(
  id: string,
): Promise<ProfitPlanView | null> {
  const plans = await listProfitPlans();
  return plans.find((plan) => plan.id === id) ?? null;
}

export async function saveProfitPlan(
  input: ProfitPlanInput,
  id?: string,
): Promise<ProfitPlanView> {
  const client = getSupabaseServerClient();
  const rules = [...input.rules].sort((a, b) => a.priority - b.priority);

  let planId = id;
  if (planId) {
    const { data, error } = await client
      .schema("app")
      .from("courier_profit_plans")
      .update(headerRow(input))
      .eq("id", planId)
      .select("id")
      .maybeSingle();
    if (error) throw new CouriersError("plan_update_failed", error.message, 500);
    if (!data) throw new CouriersError("plan_not_found", "الخطة غير موجودة.", 404);
  } else {
    const { data, error } = await client
      .schema("app")
      .from("courier_profit_plans")
      .insert(headerRow(input))
      .select("id")
      .single();
    if (error) throw new CouriersError("plan_create_failed", error.message, 500);
    planId = (data as { id: string }).id;
  }

  const { error: clearError } = await client
    .schema("app")
    .from("courier_plan_zone_rules")
    .delete()
    .eq("plan_id", planId);
  if (clearError) {
    throw new CouriersError("plan_rules_replace_failed", clearError.message, 500);
  }

  if (rules.length > 0) {
    const { error: insertError } = await client
      .schema("app")
      .from("courier_plan_zone_rules")
      .insert(rules.map((rule) => ({ plan_id: planId, ...ruleRow(rule) })));
    if (insertError) {
      throw new CouriersError("plan_rules_insert_failed", insertError.message, 500);
    }
  }

  const saved = await findProfitPlan(planId);
  if (!saved) throw new CouriersError("plan_not_found", "الخطة غير موجودة.", 404);
  return saved;
}

export async function deleteProfitPlan(id: string): Promise<void> {
  const client = getSupabaseServerClient();
  const { error } = await client
    .schema("app")
    .from("courier_profit_plans")
    .delete()
    .eq("id", id);
  if (error) throw new CouriersError("plan_delete_failed", error.message, 500);
}

export async function assignCourierPlan(
  courierId: string,
  planId: string | null,
): Promise<void> {
  const client = getSupabaseServerClient();

  if (planId) {
    const { data, error } = await client
      .schema("app")
      .from("courier_profit_plans")
      .select("id")
      .eq("id", planId)
      .maybeSingle();
    if (error) throw new CouriersError("plan_read_failed", error.message, 500);
    if (!data) throw new CouriersError("plan_not_found", "الخطة غير موجودة.", 404);
  }

  const { error } = await client
    .schema("app")
    .from("couriers")
    .update({ profit_plan_id: planId })
    .eq("id", courierId);
  if (error) {
    if (isMissingSchemaObject(error)) {
      throw new CouriersError(
        "plan_assignment_unavailable",
        "خطط الأرباح غير مفعّلة بعد.",
        409,
      );
    }
    throw new CouriersError("plan_assignment_failed", error.message, 500);
  }
}
