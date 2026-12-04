/**
 * Shared drawing primitives for the single-page reassurance contract.
 *
 * The lite document never flows onto a second page: every block draws at an
 * absolute position and wraps/truncates its own text, so a long merchant name or
 * address can never push the layout past A4. These helpers keep that contract
 * explicit and shared by the header, parties, clauses and signature blocks.
 */

import {
  PALETTE,
  wrapSpans,
  type DocumentWriter,
  type Rgb,
  type StyledSpan,
  type TextAlign,
} from "@/lib/pdf";

import { toArabicNumerals } from "../format";
import type { ContractDocumentInput } from "../input";

export const LITE_MARGIN = 34;

/** First-party signatory printed on every Kanjo contract. */
export const KANJO_SIGNATORY = {
  name: "م/ محمود الجمل",
  title: "مدير التشغيل والتعاقدات",
} as const;

export const KANJO_ENTITY =
  "شركة كاند جوو لخدمات التوصيل والتجارة الإلكترونية (ذ.م.م)";

/** Headline commission rate: the stored override wins over the resolved rate. */
export function liteCommissionRate(input: ContractDocumentInput): number {
  return input.baseCommission !== null ? input.baseCommission : input.displayRate;
}

/** Day-first Arabic date, e.g. `٢٨ / ١١ / ٢٠٢٦`. */
export function liteDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return toArabicNumerals(`${day} / ${month} / ${date.getUTCFullYear()}`);
}

/**
 * Left-to-right-overridden date so Arabic-Indic groups stay day / month / year.
 *
 * An LTR *isolate* (`\u2066…\u2069`) is not enough here: Arabic-Indic digits are
 * bidi class AN, so in an RTL paragraph they still reorder to year-first. The
 * override (`\u202D…\u202C`) forces the whole run to an even level and keeps the
 * logical day-first order on the page.
 */
export function liteDateIsolated(value: string | undefined): string {
  return `\u202D${liteDate(value)}\u202C`;
}

/** Western `DD-MM-YYYY` date for the downloadable filename and PDF title. */
export function liteFileDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}`;
}

/** LTR-isolated phone with digit-splitting whitespace removed. */
export function litePhone(value: string | undefined): string {
  const phone = value?.trim().replace(/[\s-]+/g, "");
  return phone ? `\u2066${phone}\u2069` : "—";
}

/** LTR-isolated percentage so `12%` never reorders in an Arabic line. */
export function litePercent(rate: number): string {
  return `\u2066${rate}%\u2069`;
}

export type DrawSpansOptions = {
  x: number;
  top: number;
  width: number;
  size: number;
  lineHeight?: number;
  maxLines?: number;
  align?: TextAlign;
  direction?: "rtl" | "ltr";
  color?: Rgb;
};

/**
 * Draws wrapped spans top-down, capping the line count with an ellipsis.
 *
 * Returns the `y` just below the last drawn line so the caller can continue a
 * vertical stack. Unlike the flowing engine this never starts a new page.
 */
export function drawSpans(
  writer: DocumentWriter,
  spans: StyledSpan[],
  options: DrawSpansOptions,
): number {
  const { canvas } = writer;
  const lineHeight = options.lineHeight ?? options.size * 1.45;
  const direction = options.direction ?? "rtl";
  const lines = wrapSpans(spans, options.width, options.size, writer.fonts, direction);
  if (lines.length === 0) return options.top;

  const max = Math.max(1, options.maxLines ?? lines.length);
  const take = lines.slice(0, max);
  if (lines.length > take.length) {
    const last = take[take.length - 1]!.slice();
    const tail = last[last.length - 1];
    if (tail) last[last.length - 1] = { ...tail, text: `${tail.text}…` };
    take[take.length - 1] = last;
  }

  let baseline = options.top - options.size;
  for (const line of take) {
    canvas.text(line, {
      x: options.x,
      y: baseline,
      size: options.size,
      maxWidth: options.width,
      align: options.align ?? "start",
      direction,
      color: options.color ?? PALETTE.ink,
    });
    baseline -= lineHeight;
  }
  return options.top - take.length * lineHeight;
}

/** Draws one plain paragraph through {@link drawSpans}. */
export function drawText(
  writer: DocumentWriter,
  text: string,
  options: DrawSpansOptions & { bold?: boolean },
): number {
  return drawSpans(writer, [{ text, bold: options.bold }], options);
}

/** Draws a bold label followed by its value, sharing the same wrapped flow. */
export function drawField(
  writer: DocumentWriter,
  label: string,
  value: string,
  options: DrawSpansOptions,
): number {
  return drawSpans(
    writer,
    [
      { text: `${label}: `, bold: true },
      { text: value.trim() || "—" },
    ],
    options,
  );
}
