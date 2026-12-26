import { NextResponse } from "next/server";

import { apiError, authorizeAny, readJson } from "@/lib/auth/api";
import {
  buildQuickPrintInput,
  quickPrintPayloadSchema,
} from "@/lib/contracts/quick-print";
import { renderQuickPrintContract } from "@/lib/contracts/render/pdf/quick-print";

export const dynamic = "force-dynamic";
export const runtime = "edge";

const PRINT_CAPABILITIES = [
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

/**
 * Ephemeral blank / quick-print contract PDF.
 *
 * The response is generated in memory from the submitted fields and optional
 * logo, and never records a contract, merchant row or storage object. Logo mode
 * is a temporary print aid; a later request has no knowledge of this one.
 */
export async function POST(request: Request) {
  try {
    const { session, response } = await authorizeAny(PRINT_CAPABILITIES);
    if (!session) return response;

    const payload = quickPrintPayloadSchema.parse(await readJson(request));
    const input = buildQuickPrintInput(payload);
    const logoMode = input.mode === "logo";
    const merchantName = input.merchantName;
    const bytes = await renderQuickPrintContract({
      ...input,
      documentTitle: logoMode
        ? `اتفاقية تعاون تجاري - ${merchantName || "تاجر"}`
        : "اتفاقية تعاون تجاري - عقد فارغ",
    });

    const displayName = logoMode
      ? `اتفاقية تعاون تجاري - ${merchantName || "تاجر"}.pdf`
      : "اتفاقية تعاون تجاري - عقد فارغ.pdf";
    const asciiFallback = logoMode ? "quick-contract-logo.pdf" : "blank-contract.pdf";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          `inline; filename="${asciiFallback}"; ` +
          `filename*=UTF-8''${encodeURIComponent(displayName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
