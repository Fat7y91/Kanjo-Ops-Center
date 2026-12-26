/**
 * Ephemeral single-page blank / quick-print contract renderer.
 *
 * Reuses the fixed-band one-page layout so an operator can print a
 * general-terms paper for hand-filling, or a quick version carrying a
 * temporary merchant logo and category. It never reads or writes merchant or
 * contract storage.
 */

import type { PDFImage } from "pdf-lib";

import { DocumentWriter, type PageGeometry } from "@/lib/pdf";

import { decodeQuickPrintLogo } from "./quick-print-image";
import { kanjoLogoBytes } from "./assets";
import {
  QUICK_FOOTER_Y,
  QUICK_PAGE,
  QUICK_SIGNATURE_TOP,
  type QuickPrintRenderInput,
} from "./quick-print-common";
import { drawLiteFooter } from "./lite-body";
import { LITE_MARGIN } from "./lite-common";
import { drawQuickMasthead, drawQuickCallout } from "./quick-print-header";
import { drawQuickParties } from "./quick-print-parties";
import { drawQuickClauses, drawQuickSignatures } from "./quick-print-body";

export type { QuickPrintRenderInput } from "./quick-print-common";

function buildQuickTitle(input: QuickPrintRenderInput, now: Date): string {
  const day = String(now.getUTCDate()).padStart(2, "0");
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const date = `${day}-${month}-${now.getUTCFullYear()}`;
  return input.mode === "logo"
    ? `اتفاقية تعاون تجاري - ${input.merchantName} - ${date}`
    : `اتفاقية تعاون تجاري - عقد فارغ - ${date}`;
}

export async function renderQuickPrintContract(
  input: QuickPrintRenderInput,
): Promise<Uint8Array> {
  const writer = await DocumentWriter.create(
    QUICK_PAGE as PageGeometry,
    "content",
  );
  const kanjoLogo = await writer.embedImage(kanjoLogoBytes());

  let merchantLogo: PDFImage | null = null;
  if (input.mode === "logo") {
    const decoded = decodeQuickPrintLogo(input.logoDataUri);
    if (decoded && decoded.format !== "webp") {
      merchantLogo = await writer.embedImage(decoded.bytes);
    }
  }

  const titleBase = input.documentTitle || buildQuickTitle(input, new Date());
  writer.doc.setTitle(
    titleBase.toLowerCase().endsWith(".pdf") ? titleBase : `${titleBase}.pdf`,
  );
  writer.doc.setAuthor("كانچو — منصة التوصيل والتجارة الإلكترونية");
  writer.doc.setSubject("اتفاقية تعاون تجاري وتشغيل خدمات التوصيل");

  const canvas = writer.canvas;
  const left = LITE_MARGIN;
  const width = canvas.width - LITE_MARGIN * 2;
  const top = canvas.height - QUICK_PAGE.marginTop;

  const headerBottom = drawQuickMasthead(
    writer,
    input,
    kanjoLogo,
    merchantLogo,
    top,
    left,
    width,
  );
  const calloutBottom = drawQuickCallout(
    writer,
    input,
    headerBottom - 9,
    left,
    width,
  );
  const partiesBottom = drawQuickParties(
    writer,
    input,
    calloutBottom - 9,
    left,
    width,
  );

  drawQuickClauses(writer, partiesBottom - 9, QUICK_SIGNATURE_TOP + 10, left, width);
  drawQuickSignatures(writer, input, QUICK_SIGNATURE_TOP, left, width);
  drawLiteFooter(writer, left, width, QUICK_FOOTER_Y);

  return writer.finish();
}
