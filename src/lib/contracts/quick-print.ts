import { z } from "zod";

import { normalizeBrandSpelling } from "./render/format";
import { decodeQuickPrintLogo } from "./render/pdf/quick-print-image";
import {
  DEFAULT_QUICK_PRINT_CATEGORY,
  QUICK_PRINT_LOGO_MAX_BYTES,
  QUICK_PRINT_LOGO_MAX_DATA_URI_LENGTH,
  QUICK_PRINT_MODES,
  type QuickPrintMode,
  type QuickPrintPayload,
} from "./quick-print-shared";

const quickPrintLogoDataUriSchema = z
  .string()
  .trim()
  .max(
    QUICK_PRINT_LOGO_MAX_DATA_URI_LENGTH,
    "حجم اللوجو أكبر من الحد المسموح.",
  )
  .refine(
    (value) =>
      value === "" || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(value),
    "صيغة اللوجو يجب أن تكون PNG أو JPG أو WEBP.",
  );

/**
 * Request contract for the ephemeral blank / quick-print contract PDF.
 *
 * Blank mode deliberately carries no merchant identity or logo, so an operator
 * can print a general-terms copy and fill it in by hand. Logo mode requires the
 * merchant name, business category and a real raster data URI; the image bytes
 * are sniffed so a renamed file or inline HTML never reaches the PDF embedder.
 */
export const quickPrintPayloadSchema = z
  .object({
    mode: z.enum(QUICK_PRINT_MODES),
    merchantName: z.string().trim().max(160).default(""),
    category: z.string().trim().max(120).default(""),
    logoDataUri: quickPrintLogoDataUriSchema.default(""),
  })
  .superRefine((value, ctx) => {
    if (value.mode !== "logo") return;

    if (!value.merchantName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["merchantName"],
        message: "اسم التاجر مطلوب.",
      });
    }
    if (!value.category) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["category"],
        message: "الفئة التجارية مطلوبة.",
      });
    }
    if (!value.logoDataUri) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["logoDataUri"],
        message: "اختر لوجو التاجر.",
      });
      return;
    }

    const decoded = decodeQuickPrintLogo(value.logoDataUri);
    if (!decoded) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["logoDataUri"],
        message: "ملف اللوجو غير صالح. استخدم PNG أو JPG أو WEBP.",
      });
      return;
    }
    if (decoded.format === "webp") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["logoDataUri"],
        message: "صيغة WEBP غير مدعومة للتصدير. استخدم PNG أو JPG.",
      });
      return;
    }
    if (decoded.bytes.length > QUICK_PRINT_LOGO_MAX_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["logoDataUri"],
        message: "حجم اللوجو أكبر من 2 ميجابايت.",
      });
    }
  });

export type QuickPrintPayloadInput = z.infer<typeof quickPrintPayloadSchema>;

export type QuickPrintInput = QuickPrintPayload & {
  documentTitle?: string;
};

export function buildQuickPrintInput(
  payload: QuickPrintPayload,
): QuickPrintInput {
  const logoMode = payload.mode === "logo";
  return {
    mode: payload.mode as QuickPrintMode,
    merchantName: logoMode
      ? normalizeBrandSpelling(payload.merchantName.trim())
      : "",
    category: logoMode
      ? normalizeBrandSpelling(
          payload.category.trim() || DEFAULT_QUICK_PRINT_CATEGORY,
        )
      : "",
    logoDataUri: logoMode ? payload.logoDataUri.trim() : "",
  };
}
