/**
 * Masthead and commission callout for the single-page contract.
 *
 * A full-width royal banner carries the title, the two emblems (merchant on the
 * left, Kanjo on the right), the isolated contract reference and the effective
 * date. A gold-bordered pill below it makes the commercial category and Kanjo's
 * commission rate the most visible line on the paper, because that is the term
 * the merchant actually agrees to.
 */

import {
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type Color,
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
const EMBLEM_DIAMETER = 54;
const EMBLEM_RING = 2;
const EMBLEM_PAD = 16;
const TEXT_GAP = 16;
const CIRCLE_KAPPA = 0.5522847498307936;

/** Deep royal emblem fill requested for the Kanjo mark. */
const KANJO_EMBLEM_FILL = rgb(0x2e / 255, 0x09 / 255, 0x47 / 255);
/** Warm gold used for the merchant subtitle line. */
const SUBTITLE_GOLD = rgb(0xf5 / 255, 0xc2 / 255, 0x6b / 255);

/** Clips subsequent drawing to a circle so the mascot/logo has no square box. */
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

/**
 * Draws an image scaled to cover a circular slot, cropping the overflow.
 *
 * `contain` left a ring of empty background inside the badge for non-square
 * logos; `cover` fills the circle edge-to-edge and the clip removes any corners.
 */
function drawCoverImage(
  page: PDFPage,
  image: PDFImage,
  cx: number,
  cy: number,
  radius: number,
): void {
  const diameter = radius * 2;
  if (diameter <= 0) return;
  const scale = Math.max(diameter / image.width, diameter / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
  });
}

/** First letters of up to two merchant words, used when no logo is stored. */
function merchantInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "؟";
  const letters = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join(" ");
  return letters.trim() || "؟";
}

export type EmblemOptions = {
  cx: number;
  cy: number;
  fill: Color;
  image: PDFImage | null;
  monogram?: string;
  diameter?: number;
  ring?: number;
};

/** Draws a gold-ringed circular emblem with an image or a monogram fallback. */
export function drawEmblem(
  writer: DocumentWriter,
  options: EmblemOptions,
): void {
  const { page } = writer.canvas;
  const diameter = options.diameter ?? EMBLEM_DIAMETER;
  const ring = options.ring ?? EMBLEM_RING;
  const radius = diameter / 2;
  const inner = radius - ring;

  page.drawCircle({ x: options.cx, y: options.cy, size: radius, color: PALETTE.goldWarm });
  page.drawCircle({ x: options.cx, y: options.cy, size: inner, color: options.fill });

  if (options.image) {
    clipCircle(page, options.cx, options.cy, inner);
    drawCoverImage(page, options.image, options.cx, options.cy, inner);
    page.pushOperators(popGraphicsState());
  } else if (options.monogram) {
    const size = (options.monogram.includes(" ") ? 15 : 20) * (diameter / EMBLEM_DIAMETER);
    drawText(writer, options.monogram, {
      x: options.cx - inner,
      top: options.cy + size * 0.65,
      width: inner * 2,
      size,
      align: "center",
      bold: true,
      color: PALETTE.coverRoyal,
      maxLines: 1,
    });
  }

  page.drawCircle({
    x: options.cx,
    y: options.cy,
    size: radius - ring / 2,
    borderColor: PALETTE.goldWarm,
    borderWidth: ring,
  });
}

/** Draws the executive masthead and returns the `y` at its bottom edge. */
export function drawMasthead(
  writer: DocumentWriter,
  input: ContractDocumentInput,
  kanjoLogo: PDFImage | null,
  merchantLogo: PDFImage | null,
  top: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const bottom = top - HEADER_HEIGHT;
  const radius = EMBLEM_DIAMETER / 2;
  const emblemCy = bottom + HEADER_HEIGHT / 2;

  canvas.box(
    { x: left, y: bottom, width, height: HEADER_HEIGHT },
    { fill: PALETTE.coverRoyal, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width, height: 3 },
    { fill: PALETTE.goldWarm },
  );

  // RTL reading order: the merchant sits on the left, Kanjo on the right.
  const leftCx = left + EMBLEM_PAD + radius;
  const rightCx = left + width - EMBLEM_PAD - radius;
  drawEmblem(writer, {
    cx: leftCx,
    cy: emblemCy,
    fill: PALETTE.white,
    image: merchantLogo,
    monogram: merchantInitials(input.merchantName),
  });
  drawEmblem(writer, {
    cx: rightCx,
    cy: emblemCy,
    fill: KANJO_EMBLEM_FILL,
    image: kanjoLogo,
  });

  const textX = leftCx + radius + TEXT_GAP;
  const textWidth = rightCx - radius - TEXT_GAP - textX;

  drawText(writer, "اتفاقية تعاون تجاري وتشغيل خدمات التوصيل", {
    x: textX,
    top: top - 12,
    width: textWidth,
    size: 14.5,
    align: "center",
    bold: true,
    color: PALETTE.white,
    maxLines: 1,
  });

  drawText(writer, `بين منصة «كانچو» و ${input.merchantName}`, {
    x: textX,
    top: top - 38,
    width: textWidth,
    size: 11,
    align: "center",
    bold: true,
    color: SUBTITLE_GOLD,
    maxLines: 1,
  });

  const reference = input.reference?.trim() || "—";
  drawText(
    writer,
    `رقم العقد: \u2066${reference}\u2069   ·   تاريخ السريان: ${liteDateIsolated(input.effectiveDate)}`,
    {
      x: textX,
      top: top - 64,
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
