import { rgb } from "pdf-lib";

import { A4, type PageGeometry } from "@/lib/pdf";

import { LITE_MARGIN } from "./lite-common";

export type QuickPrintRenderInput = {
  mode: "blank" | "logo";
  merchantName: string;
  category: string;
  logoDataUri: string;
  documentTitle?: string;
};

export const QUICK_PAGE: PageGeometry = {
  ...A4,
  marginTop: 30,
  marginBottom: 28,
  marginLeft: LITE_MARGIN,
  marginRight: LITE_MARGIN,
  continuationTopReserve: 0,
};

export const QUICK_SIGNATURE_TOP = 190;
export const QUICK_FOOTER_Y = 24;
export const QUICK_HEADER_HEIGHT = 112;
export const QUICK_EMBLEM_DIAMETER = 54;
export const QUICK_EMBLEM_RADIUS = QUICK_EMBLEM_DIAMETER / 2;
export const QUICK_EMBLEM_PAD = 16;
export const QUICK_TEXT_GAP = 16;

export const QUICK_KANJO_EMBLEM_FILL = rgb(
  0x2e / 255,
  0x09 / 255,
  0x47 / 255,
);
export const QUICK_SUBTITLE_GOLD = rgb(
  0xf5 / 255,
  0xc2 / 255,
  0x6b / 255,
);
export const QUICK_CLAUSE_BORDER = rgb(
  0xea / 255,
  0xe4 / 255,
  0xf2 / 255,
);
export const QUICK_EMPTY_LINE = "______________";

export function quickMerchantInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "؟";
  return (
    words
      .slice(0, 2)
      .map((word) => Array.from(word)[0] ?? "")
      .join(" ")
      .trim() || "؟"
  );
}
