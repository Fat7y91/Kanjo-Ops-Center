/**
 * Two-column parties grid for the single-page contract.
 *
 * The first party (Kanjo) sits on the reading-start (right) card and the merchant
 * on the left, matching the full contract's order. Every row is capped at two
 * lines, so an unusually long legal name or address cannot grow the card past the
 * fixed slot reserved on the single A4 page.
 */

import { countLines, PALETTE, type DocumentWriter } from "@/lib/pdf";

import type { ContractDocumentInput } from "../input";
import {
  drawField,
  drawText,
  KANJO_ENTITY,
  KANJO_SIGNATORY,
  litePhone,
  type DrawSpansOptions,
} from "./lite-common";

const CARD_HEIGHT = 128;
const CARD_HEADER = 20;
const CARD_PAD = 8;
const CARD_GAP = 12;
const FIELD_SIZE = 6.9;
const FIELD_LINE = 9.2;
const FIELD_GAP = 1.2;

type Row = { label: string; value: string };

function firstPartyRows(): Row[] {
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

function secondPartyRows(input: ContractDocumentInput): Row[] {
  return [
    { label: "الاسم التجاري", value: input.merchantName },
    { label: "الاسم القانوني", value: input.legalName?.trim() || "—" },
    {
      label: "المفوض",
      value: input.legalRepresentativeName?.trim() || input.contactName?.trim() || "—",
    },
    {
      label: "الصفة",
      value: input.legalRepresentativeTitle?.trim() || "صاحب النشاط",
    },
    {
      label: "السجل / الرقم القومي",
      value:
        input.commercialRegisterNo?.trim() ||
        input.legalRepresentativeNationalId?.trim() ||
        "—",
    },
    { label: "الهاتف", value: litePhone(input.contactPhone) },
    {
      label: "العنوان",
      value: input.legalAddress?.trim() || input.address?.trim() || "—",
    },
  ];
}

function drawCard(
  writer: DocumentWriter,
  x: number,
  top: number,
  width: number,
  title: string,
  headerFill: typeof PALETTE.coverRoyal,
  rows: Row[],
): void {
  const { canvas } = writer;
  const bottom = top - CARD_HEIGHT;
  const inner = width - CARD_PAD * 2;
  const options: DrawSpansOptions = {
    x: x + CARD_PAD,
    top: 0,
    width: inner,
    size: FIELD_SIZE,
    lineHeight: FIELD_LINE,
    maxLines: 2,
  };

  canvas.box(
    { x, y: bottom, width, height: CARD_HEIGHT },
    { fill: PALETTE.white, border: PALETTE.lineStrong, borderWidth: 1, radius: 6 },
  );
  canvas.box(
    { x, y: top - CARD_HEADER, width, height: CARD_HEADER },
    { fill: headerFill, radius: 6 },
  );
  canvas.box(
    { x, y: top - CARD_HEADER, width, height: 2 },
    { fill: PALETTE.goldWarm },
  );

  drawText(writer, title, {
    x: x + CARD_PAD,
    top: top - 6,
    width: inner,
    size: 8.2,
    align: "start",
    bold: true,
    color: PALETTE.white,
    maxLines: 1,
  });

  const bodyTop = top - CARD_HEADER - CARD_PAD;
  const bodyBottom = bottom + CARD_PAD;
  const measured = rows.map((row) => {
    const value = row.value.trim() || "—";
    const lines = Math.min(
      2,
      countLines(
        [{ text: `${row.label}: `, bold: true }, { text: value }],
        inner,
        FIELD_SIZE,
        writer.fonts,
        "rtl",
      ),
    );
    return { row, height: lines * FIELD_LINE + FIELD_GAP };
  });
  const totalHeight =
    measured.reduce((sum, item) => sum + item.height, 0) - FIELD_GAP;
  let cursor = bodyTop - Math.max(0, (bodyTop - bodyBottom - totalHeight) / 2);

  for (const { row } of measured) {
    if (cursor - FIELD_LINE < bodyBottom) break;
    cursor = drawField(writer, row.label, row.value, {
      ...options,
      top: cursor,
      color: PALETTE.inkSoft,
    });
    cursor -= FIELD_GAP;
  }
}

/** Draws both party cards and returns the `y` at the grid's bottom edge. */
export function drawParties(
  writer: DocumentWriter,
  input: ContractDocumentInput,
  top: number,
  left: number,
  width: number,
): number {
  const cardWidth = (width - CARD_GAP) / 2;
  const rightX = left + cardWidth + CARD_GAP;
  const leftX = left;

  drawCard(
    writer,
    rightX,
    top,
    cardWidth,
    "الطرف الأول: شركة كاند جوو",
    PALETTE.coverRoyal,
    firstPartyRows(),
  );
  const legalName = input.legalName?.trim();
  drawCard(
    writer,
    leftX,
    top,
    cardWidth,
    `الطرف الثاني: ${legalName || input.merchantName}`,
    PALETTE.goldDeep,
    secondPartyRows(input),
  );

  return top - CARD_HEIGHT;
}
