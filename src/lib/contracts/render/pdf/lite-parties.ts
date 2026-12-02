/**
 * Two-column parties grid for the single-page contract.
 *
 * The first party (Kanjo) sits on the reading-start (right) card and the merchant
 * on the left, matching the full contract's order. Every row is capped at two
 * lines, so an unusually long legal name or address cannot grow the card past the
 * fixed slot reserved on the single A4 page.
 */

import { PALETTE, type DocumentWriter } from "@/lib/pdf";

import type { ContractDocumentInput } from "../input";
import {
  drawField,
  drawText,
  KANJO_ENTITY,
  KANJO_SIGNATORY,
  type DrawSpansOptions,
} from "./lite-common";

const CARD_HEIGHT = 152;
const CARD_HEADER = 20;
const CARD_PAD = 8;
const CARD_GAP = 12;
const FIELD_SIZE = 6.9;
const FIELD_LINE = 8.8;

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
    { label: "الهاتف", value: input.contactPhone?.trim() || "—" },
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
  tone: typeof PALETTE.royal,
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

  let cursor = top - CARD_HEADER - CARD_PAD;
  for (const row of rows) {
    const usable = cursor - (bottom + CARD_PAD);
    if (usable < FIELD_LINE) break;
    cursor = drawField(writer, row.label, row.value, {
      ...options,
      top: cursor,
      color: PALETTE.inkSoft,
    });
    cursor -= 1.4;
  }

  canvas.rule(x + CARD_PAD, x + CARD_PAD + 34, bottom + 5, tone, 1.6);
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
    PALETTE.royal,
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
    PALETTE.goldWarm,
    secondPartyRows(input),
  );

  return top - CARD_HEIGHT;
}
