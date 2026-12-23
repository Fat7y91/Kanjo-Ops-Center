import { NextResponse } from "next/server";

import { apiError, authorizeAny, readJson } from "@/lib/auth/api";
import { catalogRevision, syncProducts } from "@/lib/catalog/store";
import { catalogSyncSchema } from "@/lib/schemas/catalog";

export const dynamic = "force-dynamic";
export const runtime = "edge";

const PRODUCT_CREATE_CAPABILITIES = [
  "add_catalog",
  "edit_catalog",
] as const;

/**
 * Offline queue drain endpoint.
 *
 * Returns a per-draft result so the client can drop acknowledged rows and keep
 * failures queued. The schema rejects a payload above 100 drafts wholesale with
 * HTTP 422 before processing; within an accepted batch each draft is handled
 * independently so one invalid product does not block the rest.
 */
export async function POST(request: Request) {
  const { session, response } = await authorizeAny([
    ...PRODUCT_CREATE_CAPABILITIES,
  ]);
  if (!session) return response;

  try {
    const { drafts } = catalogSyncSchema.parse(await readJson(request));
    const outcome = await syncProducts(drafts, {
      id: session.user.id,
      name: session.user.name,
    });
    return NextResponse.json(
      { ...outcome, revision: catalogRevision() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
