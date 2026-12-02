import { NextResponse } from "next/server";

import { apiError, authorizeAny } from "@/lib/auth/api";
import { findContractRow } from "@/lib/contracts/repository";
import {
  ContractRenderError,
  ContractRepositoryError,
} from "@/lib/contracts/errors";
import { renderContractPdf } from "@/lib/contracts/render/pdf/render";
import { resolveContractDocumentInput } from "@/lib/contracts/render/resolve";
import { getSupabaseServerClient } from "@/lib/db/supabase/server";
import { contractPdfFileBase } from "@/lib/exports/file-names";
import type { ContractTemplateMode } from "@/lib/contracts/types";

export const dynamic = "force-dynamic";
export const runtime = "edge";

const READ_CAPABILITIES = [
  "view_contracts",
  "draft_contract",
  "create_contracts",
  "edit_contract",
  "edit_contracts",
  "sign_contract",
  "sign_contracts",
  "cancel_contract",
  "delete_contracts",
  "manage_signed_contracts",
] as const;

const BUCKET = "contract-documents";

type RouteProps = { params: Promise<{ id: string }> };

/** Hex-encodes a digest buffer using Web Crypto (available on the edge runtime). */
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Renders the contract as a V1-faithful PDF on the edge runtime.
 *
 * The document is generated with the pure-JS PDF engine from the merchant
 * classification and commission so the legal clauses stay canonical, then
 * stored under `contracts/<id>.pdf` in a private bucket. The row's
 * `storage_path` and `sha256` are updated so a later fetch can serve the exact
 * bytes that were rendered.
 *
 * `GET` is the preview/print path: it renders and returns the same bytes inline
 * without persisting, so an operator can read a contract before signing it.
 * `POST` is the generate/download path and records the fingerprints.
 */
async function renderResponse(
  id: string,
  persist: boolean,
  request: Request,
): Promise<NextResponse> {
  const contract = await findContractRow(id);
  if (!contract) {
    throw new ContractRepositoryError("CONTRACT_NOT_FOUND", "العقد غير موجود.", 404);
  }

  // The query parameter is an explicit on-demand override: `?mode=full` prints
  // the 20-clause paper even for a lite contract, `?mode=lite` prints the
  // one-page summary even for a full one. With no parameter the saved template
  // wins, falling back to `full` for rows created before the migration.
  const requested = new URL(request.url).searchParams.get("mode");
  const templateMode: ContractTemplateMode =
    requested === "full"
      ? "full"
      : requested === "lite" || requested === "lite_one_page"
        ? "lite_one_page"
        : (contract.templateMode ?? "full");

  const resolved = await resolveContractDocumentInput(contract);
  const fileBase = contractPdfFileBase(templateMode, contract.merchantName);
  const input = {
    ...resolved,
    templateMode,
    documentTitle: fileBase,
  };

  let bytes: Uint8Array;
  try {
    bytes = await renderContractPdf(input);
  } catch (error) {
    // The renderer throws bare Error/TypeError/Promise rejections (missing font,
    // undecodable image, edge-runtime stream quirk) that carry no HTTP meaning.
    // Wrap them so the client gets a descriptive 500 and the real stack is
    // logged for diagnosis instead of surfacing as a generic "unexpected error".
    console.error("Contract PDF render failed", {
      contractId: id,
      reference: contract.reference,
      templateMode,
      error,
    });
    throw new ContractRenderError(
      "تعذّر إنشاء ملف العقد بصيغة PDF. تحقّق من بيانات التاجر (الشعار/الخط) ثم حاول مجدداً.",
      error,
    );
  }

  const sha256 = await sha256Hex(bytes);

  if (persist) {
    const path = `contracts/${id}-${templateMode}.pdf`;
    const client = getSupabaseServerClient();
    // Persisting the rendered bytes is best-effort: a deployment whose
    // `contract-documents` bucket has not been created yet must still return the
    // PDF the operator asked for, not a 500.
    const { error: uploadError } = await client.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (!uploadError) {
      await client
        .schema("app")
        .from("contracts")
        .update({ storage_path: path, sha256 })
        .eq("id", id);
    }
  }

  // A descriptive filename makes direct downloads and browser "Save as PDF"
  // default to the partnership contract name and the Cairo date. The ASCII
  // fallback keeps legacy clients happy, while RFC 5987 carries the Arabic
  // display name.
  const displayName = `${fileBase}.pdf`;
  const asciiFallback = `${templateMode === "lite_one_page" ? "contract-lite" : "contract"}-${contract.reference.replace(/[^A-Za-z0-9._-]/g, "")}.pdf`;
  const contentDisposition =
    `inline; filename="${asciiFallback}"; ` +
    `filename*=UTF-8''${encodeURIComponent(displayName)}`;

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition,
      "Cache-Control": "no-store",
      "X-Contract-Sha256": sha256,
    },
  });
}

export async function GET(request: Request, { params }: RouteProps) {
  try {
    const { id } = await params;
    const { session, response } = await authorizeAny(READ_CAPABILITIES);
    if (!session) return response;
    return await renderResponse(id, false, request);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, { params }: RouteProps) {
  try {
    const { id } = await params;
    const { session, response } = await authorizeAny(READ_CAPABILITIES);
    if (!session) return response;
    return await renderResponse(id, true, request);
  } catch (error) {
    return apiError(error);
  }
}
