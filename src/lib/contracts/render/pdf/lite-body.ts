/**
 * Reassuring clauses, signature cards and footer for the single-page contract.
 *
 * The five clauses are written to reassure rather than threaten: they fix the
 * commission, promise timely settlement and freedom to terminate, and drop the
 * punitive escalation language of the full paper. The signature block fills the
 * bottom slot so it can never spill onto a second page.
 */

import { rgb } from "pdf-lib";

import { PALETTE, type DocumentWriter } from "@/lib/pdf";

import { toArabicNumerals } from "../format";
import type { ContractDocumentInput } from "../input";
import { drawField, drawText, litePercent } from "./lite-common";

const CLAUSE_GAP = 5;
const CLAUSE_BORDER = rgb(0xea / 255, 0xe4 / 255, 0xf2 / 255);
const TITLE_SIZE = 8.1;
const BODY_SIZE = 7.15;
const BODY_LINE = 9.2;

const SIGN_CARD_HEIGHT = 96;
const SIGN_GAP = 12;
const SIGN_HEADER = 16;
const SIGN_PAD = 7;

export type LiteClause = { title: string; body: string };

/** The exact five reassuring clauses, with the agreed rate interpolated. */
export function liteClauses(rate: number): LiteClause[] {
  const commission = litePercent(rate);
  return [
    {
      title: "البند الأول — نطاق التعاون والاستقلالية",
      body:
        "تنضم منشأة الطرف الثاني إلى منصة «كانچو» لعرض وتوصيل منتجاتها للعملاء، وتظل هذه العلاقة شراكة تجارية مستقلة لا ترتب أي التزامات أو رسوم اشتراك ثابتة على الطرف الثاني.",
    },
    {
      title: "البند الثاني — مقابل خدمات المنصة والتشغيل",
      body:
        `تستحق منصة «كانچو» مقابل خدمات التشغيل والتسويق والتوصيل نسبة وقدرها (${commission}) فقط من قيمة الطلبات المُنفّذة عبر المنصة، وتُعرض هذه النسبة بشفافية كاملة في كشف الحساب دون أي رسوم خفية أو خصومات غير معلنة.`,
    },
    {
      title: "البند الثالث — ضمان مستحقات التاجر وسرعة التحصيل",
      body:
        "في الطلبات النقدية (الدفع عند الاستلام) يسدد مندوب «كانچو» قيمة الطلب للطرف الثاني مباشرة عند الاستلام، وفي الطلبات الإلكترونية تُحوّل مستحقات الطرف الثاني دورياً في مواعيدها المحددة كاملة بعد خصم النسبة المتفق عليها أعلاه.",
    },
    {
      title: "البند الرابع — جودة الطلبات وحفظ حقوق المنصة",
      body:
        "يحرص الطرف الثاني على تسليم الطلبات مغلّفة وبجودة تليق بعملائه، ويقر الطرفان باحترام سرية بيانات العملاء وعدم تحويل الطلبات الواردة عبر «كانچو» للتنفيذ خارج المنصة.",
    },
    {
      title: "البند الخامس — مدة الاتفاقية وحرية الإنهاء",
      body:
        "تسري هذه الاتفاقية لمدة سنة ميلادية تبدأ من تاريخ التوقيع وتتجدد تلقائياً، ويحق لأي من الطرفين إنهاؤها في أي وقت بإخطار كتابي ودون أي شروط جزائية، مع تصفية أي مستحقات قائمة بين الطرفين حتى تاريخ الإنهاء.",
    },
  ];
}

/** Draws the five clause cards inside the reserved band. */
export function drawLiteClauses(
  writer: DocumentWriter,
  rate: number,
  top: number,
  bottom: number,
  left: number,
  width: number,
): number {
  const { canvas } = writer;
  const clauses = liteClauses(rate);
  const cardHeight =
    (top - bottom - CLAUSE_GAP * (clauses.length - 1)) / clauses.length;
  let cursor = top;

  for (const clause of clauses) {
    const cardBottom = cursor - cardHeight;
    canvas.box(
      { x: left, y: cardBottom, width, height: cardHeight },
      { fill: PALETTE.white, border: CLAUSE_BORDER, borderWidth: 0.8, radius: 4 },
    );
    canvas.box(
      { x: left + width - 3, y: cardBottom, width: 3, height: cardHeight },
      { fill: PALETTE.purple, radius: 1.5 },
    );

    drawText(writer, clause.title, {
      x: left + 10,
      top: cursor - 6,
      width: width - 20,
      size: TITLE_SIZE,
      bold: true,
      color: PALETTE.royal,
      maxLines: 1,
    });

    const bodyTop = cursor - 18;
    const maxLines = Math.max(1, Math.floor((bodyTop - cardBottom - 5) / BODY_LINE));
    drawText(writer, clause.body, {
      x: left + 10,
      top: bodyTop,
      width: width - 20,
      size: BODY_SIZE,
      lineHeight: BODY_LINE,
      color: PALETTE.inkSoft,
      maxLines,
    });

    cursor = cardBottom - CLAUSE_GAP;
  }

  return cursor + CLAUSE_GAP;
}

function drawSignatureCard(
  writer: DocumentWriter,
  x: number,
  top: number,
  width: number,
  title: string,
  headerFill: typeof PALETTE.signatureFirst,
  tone: typeof PALETTE.royal,
  person: string,
  role: string,
): void {
  const { canvas } = writer;
  const bottom = top - SIGN_CARD_HEIGHT;
  const inner = width - SIGN_PAD * 2;

  canvas.box(
    { x, y: bottom, width, height: SIGN_CARD_HEIGHT },
    { fill: PALETTE.white, border: PALETTE.lineStrong, borderWidth: 0.9, radius: 5 },
  );
  canvas.box(
    { x, y: top - SIGN_HEADER, width, height: SIGN_HEADER },
    { fill: headerFill, radius: 5 },
  );

  drawText(writer, title, {
    x: x + SIGN_PAD,
    top: top - 5,
    width: inner,
    size: 7.6,
    bold: true,
    color: tone,
    maxLines: 1,
  });

  let cursor = top - SIGN_HEADER - SIGN_PAD;
  cursor = drawField(writer, "المفوض بالتوقيع", person, {
    x: x + SIGN_PAD,
    top: cursor,
    width: inner,
    size: 6.9,
    lineHeight: 8.8,
    maxLines: 1,
    color: PALETTE.inkSoft,
  });
  drawField(writer, "الصفة", role, {
    x: x + SIGN_PAD,
    top: cursor,
    width: inner,
    size: 6.9,
    lineHeight: 8.8,
    maxLines: 1,
    color: PALETTE.inkSoft,
  });

  const gridBottom = bottom + SIGN_PAD;
  const gridHeight = 34;
  const half = inner / 2;
  canvas.box(
    { x: x + SIGN_PAD, y: gridBottom, width: inner, height: gridHeight },
    { border: PALETTE.lineStrong, borderWidth: 0.7 },
  );
  canvas.vrule(x + SIGN_PAD + half, gridBottom, gridBottom + gridHeight, PALETTE.lineStrong, 0.7);
  canvas.text([{ text: "التوقيع", bold: true }], {
    x: x + SIGN_PAD + half + 4,
    y: gridBottom + gridHeight - 10,
    size: 6.6,
    maxWidth: half - 8,
    align: "center",
    color: PALETTE.muted,
  });
  canvas.text([{ text: "الختم الرسمي", bold: true }], {
    x: x + SIGN_PAD,
    y: gridBottom + gridHeight - 10,
    size: 6.6,
    maxWidth: half - 8,
    align: "center",
    color: PALETTE.muted,
  });
}

/** Draws the two signature cards and returns the `y` at their bottom edge. */
export function drawLiteSignatures(
  writer: DocumentWriter,
  input: ContractDocumentInput,
  top: number,
  left: number,
  width: number,
): number {
  const cardWidth = (width - SIGN_GAP) / 2;
  const legalName = input.legalName?.trim();

  drawSignatureCard(
    writer,
    left + cardWidth + SIGN_GAP,
    top,
    cardWidth,
    "الطرف الأول: شركة كاند جوو",
    PALETTE.signatureFirst,
    PALETTE.royal,
    "م/ محمود الجمل",
    "مدير التشغيل والتعاقدات",
  );
  drawSignatureCard(
    writer,
    left,
    top,
    cardWidth,
    `الطرف الثاني: ${legalName || input.merchantName}`,
    PALETTE.signatureSecond,
    PALETTE.goldDeep,
    input.legalRepresentativeName?.trim() || input.contactName?.trim() || "—",
    input.legalRepresentativeTitle?.trim() || "صاحب النشاط",
  );

  return top - SIGN_CARD_HEIGHT;
}

/** Draws the single-line footer pinned to the bottom safe band. */
export function drawLiteFooter(
  writer: DocumentWriter,
  left: number,
  width: number,
  y: number,
): void {
  const { canvas } = writer;
  canvas.rule(left, left + width, y + 12, PALETTE.line, 0.7);
  const footer =
    "شركة كاند جوو لخدمات التوصيل والتجارة الإلكترونية " +
    `\u2066© ${toArabicNumerals(2026)}\u2069 · \u2066kanjo.com.eg\u2069 · ` +
    "صفحة ١ من ١";
  drawText(writer, footer, {
    x: left,
    top: y + 8,
    width,
    size: 7,
    align: "center",
    color: PALETTE.muted,
    maxLines: 1,
  });
}
