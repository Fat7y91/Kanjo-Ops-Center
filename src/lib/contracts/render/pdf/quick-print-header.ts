import type { PDFImage } from "pdf-lib";

import type { DocumentWriter } from "@/lib/pdf";
import { PALETTE } from "@/lib/pdf";

import {
  QUICK_EMPTY_LINE,
  QUICK_HEADER_HEIGHT,
  QUICK_HEADER_SUBTITLE,
  QUICK_HEADER_TITLE,
  QUICK_KANJO_EMBLEM_FILL,
  QUICK_SUBTITLE_GOLD,
  quickMerchantInitials,
  quickPrintHeaderLayout,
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
  const dualLogo = logoMode && merchantLogo !== null;

  canvas.box(
    { x: left, y: bottom, width, height: QUICK_HEADER_HEIGHT },
    { fill: PALETTE.coverRoyal, radius: 8 },
  );
  canvas.box(
    { x: left, y: bottom, width, height: 3 },
    { fill: PALETTE.goldWarm },
  );

  const layout = quickPrintHeaderLayout({ dualLogo, left, width });

  if (layout.hasMerchantEmblem && layout.merchantCenterX !== null) {
    drawEmblem(writer, {
      cx: layout.merchantCenterX,
      cy: emblemCy,
      fill: PALETTE.white,
      image: merchantLogo,
      monogram: quickMerchantInitials(input.merchantName),
    });
  }

  drawEmblem(writer, {
    cx: layout.kanjoCenterX,
    cy: emblemCy,
    fill: QUICK_KANJO_EMBLEM_FILL,
    image: kanjoLogo,
    monogram: dualLogo ? undefined : "كانچو",
    diameter: layout.kanjoDiameter,
    ring: dualLogo ? 2 : 2.8,
  });

  drawText(writer, QUICK_HEADER_TITLE, {
    x: layout.textX,
    top: top - 12,
    width: layout.textWidth,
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
      : QUICK_HEADER_SUBTITLE,
    {
      x: layout.textX,
      top: top - 38,
      width: layout.textWidth,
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
      x: layout.textX,
      top: top - 64,
      width: layout.textWidth,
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
