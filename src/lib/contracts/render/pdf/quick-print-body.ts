import type { DocumentWriter } from "@/lib/pdf";
import { PALETTE } from "@/lib/pdf";

import {
  QUICK_CLAUSE_BORDER,
  QUICK_EMPTY_LINE,
  type QuickPrintRenderInput,
} from "./quick-print-common";
import { drawField, drawSpans, drawText, KANJO_SIGNATORY } from "./lite-common";

const BLANK_CLAUSES = [
  {
    title: "البند الأول — نطاق التعاون والاستقلالية",
    body: "تنضم منشأة الطرف الثاني إلى منصة «كانچو» لعرض وتوصيل منتجاتها للعملاء، وتظل هذه العلاقة شراكة تجارية مستقلة لا ترتب أي التزامات أو رسوم اشتراك ثابتة على الطرف الثاني.",
  },
  {
    title: "البند الثاني — مقابل خدمات المنصة والتشغيل",
    body: "تستحق منصة «كانچو» مقابل خدمات التشغيل والتسويق والتوصيل نسبة وقدرها (__________%) فقط من قيمة الطلبات المُنفّذة عبر المنصة، وتُعرض هذه النسبة بشفافية كاملة في كشف الحساب دون أي رسوم خفية أو خصومات غير معلنة.",
  },
  {
    title: "البند الثالث — ضمان مستحقات التاجر وسرعة التحصيل",
    body: "في الطلبات النقدية (الدفع عند الاستلام) يسدد مندوب «كانچو» قيمة الطلب للطرف الثاني مباشرة عند الاستلام، وفي الطلبات الإلكترونية تُحوّل مستحقات الطرف الثاني دورياً في مواعيدها المحددة كاملة بعد خصم النسبة المتفق عليها أعلاه.",
  },
  {
    title: "البند الرابع — جودة الطلبات وحفظ حقوق المنصة",
    body: "يحرص الطرف الثاني على تسليم الطلبات مغلّفة وبجودة تليق بعملائه، ويقر الطرفان باحترام سرية بيانات العملاء وعدم تحويل الطلبات الواردة عبر «كانچو» للتنفيذ خارج المنصة.",
  },
  {
    title: "البند الخامس — مدة الاتفاقية وحرية الإنهاء",
    body: "تسري هذه الاتفاقية لمدة سنة ميلادية تبدأ من تاريخ التوقيع وتتجدد تلقائياً، ويحق لأي من الطرفين إنهاؤها في أي وقت بإخطار كتابي ودون أي شروط جزائية، مع تصفية أي مستحقات قائمة بين الطرفين حتى تاريخ الإنهاء.",
  },
];

export function drawQuickClauses(
  writer: DocumentWriter,
  top: number,
  bottom: number,
  left: number,
  width: number,
): void {
  const { canvas } = writer;
  const gap = 5;
  const cardHeight =
    (top - bottom - gap * (BLANK_CLAUSES.length - 1)) / BLANK_CLAUSES.length;
  let cursor = top;

  for (const clause of BLANK_CLAUSES) {
    const cardBottom = cursor - cardHeight;
    canvas.box(
      { x: left, y: cardBottom, width, height: cardHeight },
      { fill: PALETTE.white, border: QUICK_CLAUSE_BORDER, borderWidth: 0.8, radius: 4 },
    );
    canvas.box(
      { x: left + width - 3, y: cardBottom, width: 3, height: cardHeight },
      { fill: PALETTE.purple, radius: 1.5 },
    );
    drawText(writer, clause.title, {
      x: left + 10,
      top: cursor - 6,
      width: width - 20,
      size: 8.1,
      bold: true,
      color: PALETTE.royal,
      maxLines: 1,
    });
    const bodyTop = cursor - 18;
    const maxLines = Math.max(1, Math.floor((bodyTop - cardBottom - 5) / 9.2));
    drawSpans(writer, [{ text: clause.body }], {
      x: left + 10,
      top: bodyTop,
      width: width - 20,
      size: 7.15,
      lineHeight: 9.2,
      color: PALETTE.inkSoft,
      maxLines,
    });
    cursor = cardBottom - gap;
  }
}

function drawQuickSignatureCard(
  writer: DocumentWriter,
  x: number,
  top: number,
  width: number,
  title: string,
  headerFill: (typeof PALETTE)["signatureFirst"],
  tone: (typeof PALETTE)["royal"],
  person: string,
  role: string,
): void {
  const { canvas } = writer;
  const height = 96;
  const pad = 7;
  const header = 16;
  const bottom = top - height;
  const inner = width - pad * 2;

  canvas.box(
    { x, y: bottom, width, height },
    { fill: PALETTE.white, border: PALETTE.lineStrong, borderWidth: 0.9, radius: 5 },
  );
  canvas.box(
    { x, y: top - header, width, height: header },
    { fill: headerFill, radius: 5 },
  );
  drawText(writer, title, {
    x: x + pad,
    top: top - 5,
    width: inner,
    size: 7.6,
    bold: true,
    color: tone,
    maxLines: 1,
  });

  let cursor = top - header - pad;
  cursor = drawField(writer, "المفوض بالتوقيع", person, {
    x: x + pad,
    top: cursor,
    width: inner,
    size: 6.9,
    lineHeight: 8.8,
    maxLines: 1,
    color: PALETTE.inkSoft,
  });
  drawField(writer, "الصفة", role, {
    x: x + pad,
    top: cursor,
    width: inner,
    size: 6.9,
    lineHeight: 8.8,
    maxLines: 1,
    color: PALETTE.inkSoft,
  });

  const gridBottom = bottom + pad;
  const gridHeight = 34;
  const splitAt = pad + inner * 0.42;
  canvas.box(
    { x: x + pad, y: gridBottom, width: inner, height: gridHeight },
    { border: PALETTE.lineStrong, borderWidth: 0.7 },
  );
  canvas.vrule(
    x + splitAt,
    gridBottom,
    gridBottom + gridHeight,
    PALETTE.lineStrong,
    0.7,
  );
  canvas.text([{ text: "التوقيع", bold: true }], {
    x: x + pad,
    y: gridBottom + gridHeight - 10,
    size: 6.6,
    maxWidth: splitAt - pad - 4,
    align: "center",
    color: PALETTE.muted,
  });
  canvas.text([{ text: "الختم الرسمي", bold: true }], {
    x: x + splitAt + 4,
    y: gridBottom + gridHeight - 10,
    size: 6.6,
    maxWidth: inner - (splitAt - pad) - 8,
    align: "center",
    color: PALETTE.muted,
  });
}

export function drawQuickSignatures(
  writer: DocumentWriter,
  input: QuickPrintRenderInput,
  top: number,
  left: number,
  width: number,
): void {
  const gap = 12;
  const cardWidth = (width - gap) / 2;
  drawQuickSignatureCard(
    writer,
    left + cardWidth + gap,
    top,
    cardWidth,
    "الطرف الأول: شركة كاند جوو",
    PALETTE.signatureFirst,
    PALETTE.royal,
    `${KANJO_SIGNATORY.name}`,
    KANJO_SIGNATORY.title,
  );
  drawQuickSignatureCard(
    writer,
    left,
    top,
    cardWidth,
    input.mode === "logo"
      ? `الطرف الثاني: ${input.merchantName}`
      : "الطرف الثاني: التاجر",
    PALETTE.signatureSecond,
    PALETTE.goldDeep,
    QUICK_EMPTY_LINE,
    "صاحب النشاط / المفوض بالتوقيع",
  );
}
