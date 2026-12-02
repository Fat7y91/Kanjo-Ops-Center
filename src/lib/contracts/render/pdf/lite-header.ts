/**
 * Masthead and commission callout for the single-page contract.
 *
 * A full-width royal banner carries the title, the one-page badge, the isolated
 * contract reference and the effective date. A gold-bordered pill below it makes
 * the commercial category and Kanjo's commission rate the most visible line on
 * the paper, because that is the term the merchant actually agrees to.
 */

import type { PDFImage } from "pdf-lib";

import { PALETTE, type DocumentWriter } from "@/lib/pdf";

import type { ContractDocumentInput } from "../input";
import {
  drawText,
  liteCommissionRate,
  liteDate,
  litePercent,
} from "./lite-common";

const HEADER_HEIGHT = 112;
const EMBLEM = 62;
const BADGE_WIDTH = 176;

/** Draws the executive masthead and returns the `y` at its bottom edge. */
export function drawMasthead(
  writer: DocumentWriter,
  input: ContractDocumentInput,
  logo: PDFImage | null,
  top: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const bottom = top - HEADER_HEIGHT;

  canvas.box(
    { x: left, y: bottom, width, height: HEADER_HEIGHT },
    { fill: PALETTE.coverRoyal, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width, height: 3 },
    { fill: PALETTE.goldWarm },
  );

  const emblemX = left + width - EMBLEM - 16;
  const emblemY = bottom + (HEADER_HEIGHT - EMBLEM) / 2;
  canvas.box(
    { x: emblemX, y: emblemY, width: EMBLEM, height: EMBLEM },
    { fill: PALETTE.white, border: PALETTE.goldWarm, borderWidth: 1.6, radius: 12 },
  );
  if (logo) {
    canvas.page.drawImage(logo, {
      x: emblemX + 8,
      y: emblemY + 8,
      width: EMBLEM - 16,
      height: EMBLEM - 16,
    });
  }

  const textX = left + 16;
  const textWidth = emblemX - textX - 18;
  const centerX = textX + textWidth / 2;

  drawText(writer, "اتفاقية شراكة تجارية وتحديد نسبة تشغيل", {
    x: textX,
    top: top - 14,
    width: textWidth,
    size: 15,
    align: "center",
    bold: true,
    color: PALETTE.white,
    maxLines: 1,
  });

  const badgeY = top - 54;
  canvas.box(
    { x: centerX - BADGE_WIDTH / 2, y: badgeY, width: BADGE_WIDTH, height: 19 },
    { fill: PALETTE.goldSoft, border: PALETTE.goldWarm, borderWidth: 1, radius: 9 },
  );
  drawText(writer, "نسخة مبسطة · ورقة واحدة", {
    x: centerX - BADGE_WIDTH / 2,
    top: badgeY + 14,
    width: BADGE_WIDTH,
    size: 8,
    align: "center",
    bold: true,
    color: PALETTE.royalDeep,
    maxLines: 1,
  });

  const reference = input.reference?.trim() || "—";
  drawText(
    writer,
    `رقم العقد: \u2066${reference}\u2069   ·   تاريخ السريان: ${liteDate(input.effectiveDate)}`,
    {
      x: textX,
      top: top - 66,
      width: textWidth,
      size: 7.8,
      align: "center",
      color: PALETTE.goldBright,
      maxLines: 1,
    },
  );

  return bottom;
}

/** Draws the highlighted commission callout and returns its bottom edge. */
export function drawCommissionCallout(
  writer: DocumentWriter,
  input: ContractDocumentInput,
  top: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const height = 36;
  const bottom = top - height;
  const rate = liteCommissionRate(input);

  canvas.box(
    { x: left, y: bottom, width, height },
    { fill: PALETTE.goldSoft, border: PALETTE.goldWarm, borderWidth: 1.2, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width: 5, height },
    { fill: PALETTE.goldWarm, radius: 2 },
  );

  const category = input.category?.trim() || "غير محدد";
  const line =
    `الفئة التجارية: ${category}   |   نسبة مقابل خدمات المنصة والتشغيل: ` +
    `${litePercent(rate)} فقط (دون أي رسوم اشتراك أو رسوم خفية)`;

  drawText(writer, line, {
    x: left + 16,
    top: bottom + height - 12,
    width: width - 30,
    size: 8.6,
    align: "center",
    bold: true,
    color: PALETTE.royalDeep,
    maxLines: 2,
    lineHeight: 11,
  });

  return bottom;
}
