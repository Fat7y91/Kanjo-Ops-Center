import type { DocumentWriter } from "@/lib/pdf";
import { PALETTE } from "@/lib/pdf";

import {
  QUICK_EMPTY_LINE,
  type QuickPrintRenderInput,
} from "./quick-print-common";
import {
  drawField,
  drawText,
  KANJO_ENTITY,
  KANJO_SIGNATORY,
} from "./lite-common";

type QuickPartyRow = { label: string; value: string };

function firstPartyRows(): QuickPartyRow[] {
  return [
    { label: "الاسم القانوني", value: KANJO_ENTITY },
    { label: "السجل التجاري (س.ت)", value: "٣٠٨٢٣٤" },
    { label: "البطاقة الضريبية (ب.ض)", value: "٧٨٣-٤١٠-٨٥٩" },
    { label: "المقر", value: "طنطا، الغربية" },
    {
      label: "يمثلها",
      value: `${KANJO_SIGNATORY.name} (${KANJO_SIGNATORY.title})`,
    },
  ];
}

function secondPartyRows(input: QuickPrintRenderInput): QuickPartyRow[] {
  if (input.mode === "logo") {
    return [
      { label: "الاسم التجاري", value: input.merchantName },
      { label: "الفئة التجارية", value: input.category },
      { label: "الاسم القانوني", value: QUICK_EMPTY_LINE },
      { label: "المفوض", value: QUICK_EMPTY_LINE },
      { label: "الصفة", value: "صاحب النشاط / المفوض بالتوقيع" },
      { label: "الهاتف", value: QUICK_EMPTY_LINE },
      { label: "العنوان", value: QUICK_EMPTY_LINE },
    ];
  }
  return [
    { label: "الاسم التجاري", value: QUICK_EMPTY_LINE },
    { label: "الفئة التجارية", value: QUICK_EMPTY_LINE },
    { label: "الاسم القانوني", value: QUICK_EMPTY_LINE },
    { label: "المفوض", value: QUICK_EMPTY_LINE },
    { label: "الصفة", value: "صاحب النشاط / المفوض بالتوقيع" },
    { label: "السجل / الرقم القومي", value: QUICK_EMPTY_LINE },
    { label: "الهاتف / البريد", value: QUICK_EMPTY_LINE },
    { label: "العنوان", value: QUICK_EMPTY_LINE },
  ];
}

function drawQuickCard(
  writer: DocumentWriter,
  x: number,
  top: number,
  width: number,
  title: string,
  headerFill: (typeof PALETTE)["coverRoyal"],
  rows: QuickPartyRow[],
): void {
  const { canvas } = writer;
  const cardHeight = 128;
  const cardHeader = 20;
  const pad = 8;
  const inner = width - pad * 2;
  const bottom = top - cardHeight;
  const fieldSize = 6.9;
  const fieldLine = 9.2;
  const fieldGap = 1.2;

  canvas.box(
    { x, y: bottom, width, height: cardHeight },
    { fill: PALETTE.white, border: PALETTE.lineStrong, borderWidth: 1, radius: 6 },
  );
  canvas.box(
    { x, y: top - cardHeader, width, height: cardHeader },
    { fill: headerFill, radius: 6 },
  );
  canvas.box(
    { x, y: top - cardHeader, width, height: 2 },
    { fill: PALETTE.goldWarm },
  );

  drawText(writer, title, {
    x: x + pad,
    top: top - 6,
    width: inner,
    size: 8.2,
    align: "start",
    bold: true,
    color: PALETTE.white,
    maxLines: 1,
  });

  let cursor = top - cardHeader - 10;
  const bodyBottom = bottom + pad;
  for (const row of rows) {
    if (cursor - fieldLine < bodyBottom) break;
    cursor = drawField(writer, row.label, row.value, {
      x: x + pad,
      top: cursor,
      width: inner,
      size: fieldSize,
      lineHeight: fieldLine,
      maxLines: 2,
      color: PALETTE.inkSoft,
    });
    cursor -= fieldGap;
  }
}

export function drawQuickParties(
  writer: DocumentWriter,
  input: QuickPrintRenderInput,
  top: number,
  left: number,
  width: number,
): number {
  const gap = 12;
  const cardWidth = (width - gap) / 2;
  drawQuickCard(
    writer,
    left + cardWidth + gap,
    top,
    cardWidth,
    "الطرف الأول: شركة كاند جوو",
    PALETTE.coverRoyal,
    firstPartyRows(),
  );
  drawQuickCard(
    writer,
    left,
    top,
    cardWidth,
    input.mode === "logo"
      ? `الطرف الثاني: ${input.merchantName}`
      : "الطرف الثاني: بيانات التاجر",
    PALETTE.goldDeep,
    secondPartyRows(input),
  );
  return top - 128;
}
