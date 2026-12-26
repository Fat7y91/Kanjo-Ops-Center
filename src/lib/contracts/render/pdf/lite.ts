/**
 * Single-page reassurance contract renderer.
 *
 * A deliberately flat layout: one A4 page, no cover, no flowing engine and no
 * `ensure` calls, so the document can never grow a second page. The masthead,
 * parties grid, commission pill, five clauses, signature cards and footer each
 * own a fixed vertical band, and every block truncates its own text to stay
 * inside it.
 */

import { A4, DocumentWriter, type PageGeometry } from "@/lib/pdf";

import type { ContractDocumentInput } from "../input";
import { decodeLogoDataUri, kanjoLogoBytes } from "./assets";
import { drawLiteFooter, drawLiteClauses, drawLiteSignatures } from "./lite-body";
import { LITE_MARGIN, liteCommissionRate, liteFileDate } from "./lite-common";
import { drawCommissionCallout, drawMasthead } from "./lite-header";
import { drawParties } from "./lite-parties";

const LITE_PAGE: PageGeometry = {
  ...A4,
  marginTop: 30,
  marginBottom: 28,
  marginLeft: LITE_MARGIN,
  marginRight: LITE_MARGIN,
  continuationTopReserve: 0,
};

/** Fixed bottom of the signature band; the footer occupies the safe band below. */
const SIGNATURE_TOP = 190;
const FOOTER_Y = 24;

export async function renderContractLite(
  input: ContractDocumentInput,
): Promise<Uint8Array> {
  const writer = await DocumentWriter.create(LITE_PAGE, "content");
  const kanjoLogo = await writer.embedImage(kanjoLogoBytes());

  const merchantBytes = decodeLogoDataUri(input.merchantLogo);
  const merchantLogo = merchantBytes
    ? await writer.embedImage(merchantBytes)
    : null;

  const titleBase =
    input.documentTitle ??
    `اتفاقية تعاون تجاري - ${input.merchantName} - ${liteFileDate(input.effectiveDate)}`;
  const title = titleBase.toLowerCase().endsWith(".pdf")
    ? titleBase
    : `${titleBase}.pdf`;
  writer.doc.setTitle(title);
  writer.doc.setAuthor("كانچو — منصة التوصيل والتجارة الإلكترونية");
  writer.doc.setSubject("اتفاقية تعاون تجاري وتشغيل خدمات التوصيل");

  const canvas = writer.canvas;
  const left = LITE_MARGIN;
  const width = canvas.width - LITE_MARGIN * 2;
  const top = canvas.height - LITE_PAGE.marginTop;

  const headerBottom = drawMasthead(
    writer,
    input,
    kanjoLogo,
    merchantLogo,
    top,
    left,
    width,
  );
  const commissionBottom = drawCommissionCallout(
    writer,
    input,
    headerBottom - 9,
    left,
    width,
  );
  const partiesBottom = drawParties(writer, input, commissionBottom - 9, left, width);

  drawLiteClauses(
    writer,
    liteCommissionRate(input),
    partiesBottom - 9,
    SIGNATURE_TOP + 10,
    left,
    width,
  );
  drawLiteSignatures(writer, input, SIGNATURE_TOP, left, width);
  drawLiteFooter(writer, left, width, FOOTER_Y);

  return writer.finish();
}
