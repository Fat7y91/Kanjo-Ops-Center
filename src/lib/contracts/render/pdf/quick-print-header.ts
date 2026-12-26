import type { PDFImage } from "pdf-lib";

import type { DocumentWriter } from "@/lib/pdf";
import { PALETTE } from "@/lib/pdf";

import {
  QUICK_EMBLEM_DIAMETER,
  QUICK_EMBLEM_PAD,
  QUICK_EMBLEM_RADIUS,
  QUICK_EMPTY_LINE,
  QUICK_HEADER_HEIGHT,
  QUICK_KANJO_EMBLEM_FILL,
  QUICK_SUBTITLE_GOLD,
  QUICK_TEXT_GAP,
  quickMerchantInitials,
  type QuickPrintRenderInput,
} from "./quick-print-common";
import { drawText } from "./lite-common";
import { drawEmblem } from "./lite-header";

export function drawQuickMasthead(
  writer: DocumentWriter,
  input: QuickPrintRenderInput,
  kanjoLogo: PDFImage | null,
  merchantLogo: PDFImage | null,
  top: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const bottom = top - QUICK_HEADER_HEIGHT;
  const emblemCy = bottom + QUICK_HEADER_HEIGHT / 2;
  const logoMode = input.mode === "logo";

  canvas.box(
    { x: left, y: bottom, width, height: QUICK_HEADER_HEIGHT },
    { fill: PALETTE.coverRoyal, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width, height: 3 },
    { fill: PALETTE.goldWarm },
  );

  const leftCx = left + QUICK_EMBLEM_PAD + QUICK_EMBLEM_RADIUS;
  const rightCx = left + width - QUICK_EMBLEM_PAD - QUICK_EMBLEM_RADIUS;

  if (logoMode) {
    drawEmblem(writer, {
      cx: leftCx,
      cy: emblemCy,
      fill: PALETTE.white,
      image: merchantLogo,
      monogram: quickMerchantInitials(input.merchantName),
    });
  } else {
    canvas.box(
      {
        x: leftCx - QUICK_EMBLEM_RADIUS,
        y: emblemCy - QUICK_EMBLEM_RADIUS,
        width: QUICK_EMBLEM_DIAMETER,
        height: QUICK_EMBLEM_DIAMETER,
      },
      { border: PALETTE.goldWarm, borderWidth: 1.1, radius: QUICK_EMBLEM_RADIUS },
    );
    drawText(writer, "شروط عامة", {
      x: leftCx - QUICK_EMBLEM_RADIUS + 4,
      top: emblemCy + 5,
      width: QUICK_EMBLEM_DIAMETER - 8,
      size: 7.6,
      align: "center",
      bold: true,
      color: PALETTE.goldBright,
      maxLines: 2,
      lineHeight: 9,
    });
  }

  drawEmblem(writer, {
    cx: rightCx,
    cy: emblemCy,
    fill: QUICK_KANJO_EMBLEM_FILL,
    image: kanjoLogo,
  });

  const textX = leftCx + QUICK_EMBLEM_RADIUS + QUICK_TEXT_GAP;
  const textWidth = rightCx - QUICK_EMBLEM_RADIUS - QUICK_TEXT_GAP - textX;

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

  drawText(
    writer,
    logoMode
      ? `بين منصة «كانچو» و ${input.merchantName}`
      : "عقد فارغ بشروط عامة — يُستكمل بيانات الطرف الثاني عند التوقيع",
    {
      x: textX,
      top: top - 38,
      width: textWidth,
      size: 9.5,
      align: "center",
      bold: true,
      color: QUICK_SUBTITLE_GOLD,
      maxLines: 2,
      lineHeight: 12,
    },
  );

  drawText(
    writer,
    `رقم العقد: ${QUICK_EMPTY_LINE}   ·   تاريخ السريان: ${QUICK_EMPTY_LINE}`,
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

export function drawQuickCallout(
  writer: DocumentWriter,
  input: QuickPrintRenderInput,
  top: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const height = 40;
  const bottom = top - height;

  canvas.box(
    { x: left, y: bottom, width, height },
    { fill: PALETTE.goldSoft, border: PALETTE.goldWarm, borderWidth: 1.2, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width: 5, height },
    { fill: PALETTE.goldWarm, radius: 2 },
  );

  const category = input.mode === "logo" ? input.category : "__________";
  const line =
    `الفئة التجارية: ${category}   |   مقابل خدمات المنصة والتوصيل: ` +
    "(__________%) فقط (بدون أي رسوم اشتراك أو مصاريف خفية)";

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
