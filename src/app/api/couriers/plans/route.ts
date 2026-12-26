import { NextResponse } from "next/server";

import { apiError, authorize, authorizeAny, readJson } from "@/lib/auth/api";
import {
  createProfitPlan,
  listProfitPlansPayload,
} from "@/lib/couriers/profit-plans-service";

export const dynamic = "force-dynamic";
export const runtime = "edge";

export async function GET() {
  const { session, response } = await authorizeAny([
    "view_courier_plans",
    "manage_courier_plans",
  ]);
  if (!session) return response;

  try {
    const payload = await listProfitPlansPayload();
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const { session, response } = await authorize("manage_courier_plans");
  if (!session) return response;

  try {
    const plan = await createProfitPlan(await readJson(request));
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
