/**
 * Masthead and commission callout for the single-page contract.
 *
 * A full-width royal banner carries the title, the one-page badge, the isolated
 * contract reference and the effective date. A gold-bordered pill below it makes
 * the commercial category and Kanjo's commission rate the most visible line on
 * the paper, because that is the term the merchant actually agrees to.
 */

import {
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import { PALETTE, type DocumentWriter } from "@/lib/pdf";

import type { ContractDocumentInput } from "../input";
import {
  drawText,
  liteCommissionRate,
  liteDateIsolated,
  litePercent,
} from "./lite-common";

const HEADER_HEIGHT = 112;
const EMBLEM = 62;
const BADGE_WIDTH = 196;
const CIRCLE_KAPPA = 0.5522847498307936;

/** Clips subsequent drawing to a circle so the JPEG mascot has no square box. */
function clipCircle(page: PDFPage, cx: number, cy: number, radius: number): void {
  const k = radius * CIRCLE_KAPPA;
  page.pushOperators(
    pushGraphicsState(),
    moveTo(cx + radius, cy),
    appendBezierCurve(cx + radius, cy + k, cx + k, cy + radius, cx, cy + radius),
    appendBezierCurve(cx - k, cy + radius, cx - radius, cy + k, cx - radius, cy),
    appendBezierCurve(cx - radius, cy - k, cx - k, cy - radius, cx, cy - radius),
    appendBezierCurve(cx + k, cy - radius, cx + radius, cy - k, cx + radius, cy),
    closePath(),
    clip(),
    endPath(),
  );
}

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

  const emblemRadius = EMBLEM / 2;
  const emblemCx = left + width - emblemRadius - 16;
  const emblemCy = bottom + HEADER_HEIGHT / 2;
  canvas.page.drawCircle({
    x: emblemCx,
    y: emblemCy,
    size: emblemRadius,
    color: PALETTE.goldWarm,
  });
  canvas.page.drawCircle({
    x: emblemCx,
    y: emblemCy,
    size: emblemRadius - 3,
    color: PALETTE.royalDeep,
  });
  if (logo) {
    const imageRadius = emblemRadius - 5;
    clipCircle(canvas.page, emblemCx, emblemCy, imageRadius);
    canvas.page.drawImage(logo, {
      x: emblemCx - imageRadius,
      y: emblemCy - imageRadius,
      width: imageRadius * 2,
      height: imageRadius * 2,
    });
    canvas.page.pushOperators(popGraphicsState());
  }

  const textX = left + 16;
  const textWidth = emblemCx - emblemRadius - textX - 18;
  const centerX = textX + textWidth / 2;

  drawText(writer, "اتفاقية تعاون تجاري وتشغيل خدمات التوصيل", {
    x: textX,
    top: top - 14,
    width: textWidth,
    size: 14.5,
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
  drawText(writer, "نموذج التعاقد المبسّط · صفحة واحدة", {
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
    `رقم العقد: \u2066${reference}\u2069   ·   تاريخ السريان: ${liteDateIsolated(input.effectiveDate)}`,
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
  const height = 40;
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
    `الفئة التجارية: ${category}   |   مقابل خدمات المنصة والتوصيل: ` +
    `${litePercent(rate)} فقط (بدون أي رسوم اشتراك أو مصاريف خفية)`;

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
