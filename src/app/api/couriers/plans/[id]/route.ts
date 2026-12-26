import { NextResponse } from "next/server";

import { apiError, authorize, authorizeAny, readJson } from "@/lib/auth/api";
import { findProfitPlan } from "@/lib/couriers/profit-plans-repository";
import {
  removeProfitPlan,
  updateProfitPlan,
} from "@/lib/couriers/profit-plans-service";

export const dynamic = "force-dynamic";
export const runtime = "edge";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await authorizeAny([
    "view_courier_plans",
    "manage_courier_plans",
  ]);
  if (!session) return response;

  try {
    const { id } = await context.params;
    const plan = await findProfitPlan(id);
    if (!plan) {
      return NextResponse.json(
        { error: "الخطة غير موجودة.", code: "plan_not_found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ plan }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { session, response } = await authorize("manage_courier_plans");
  if (!session) return response;

  try {
    const { id } = await context.params;
    const plan = await updateProfitPlan(id, await readJson(request));
    return NextResponse.json({ plan });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, response } = await authorize("manage_courier_plans");
  if (!session) return response;

  try {
    const { id } = await context.params;
    await removeProfitPlan(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
