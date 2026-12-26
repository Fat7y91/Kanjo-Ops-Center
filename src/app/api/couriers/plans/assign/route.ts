import { NextResponse } from "next/server";

import { apiError, authorize, readJson } from "@/lib/auth/api";
import { reassignCourierPlan } from "@/lib/couriers/profit-plans-service";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * One-click plan reassignment. Gated by `manage_courier_plans` rather than the
 * roster's `manage_couriers`: changing which profit plan a partner is paid on
 * is a pricing decision, not a profile edit.
 */
export async function POST(request: Request) {
  const { session, response } = await authorize("manage_courier_plans");
  if (!session) return response;

  try {
    const body = (await readJson(request)) as {
      courierId?: unknown;
      planId?: unknown;
    };

    if (typeof body.courierId !== "string" || body.courierId.trim() === "") {
      return NextResponse.json(
        { error: "المندوب غير محدد.", code: "invalid_courier" },
        { status: 422 },
      );
    }

    const planId =
      typeof body.planId === "string" && body.planId.trim() !== ""
        ? body.planId.trim()
        : null;

    await reassignCourierPlan(body.courierId, planId);
    return NextResponse.json({ ok: true, courierId: body.courierId, planId });
  } catch (error) {
    return apiError(error);
  }
}
