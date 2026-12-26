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
export const QUICK_HEADER_TITLE =
  "اتفاقية تعاون تجاري وتشغيل خدمات التوصيل";
export const QUICK_HEADER_SUBTITLE =
  "منصة «كانچو» للتوصيل والتجارة الإلكترونية";
export const QUICK_FOOTER_Y = 24;
export const QUICK_HEADER_HEIGHT = 112;
export const QUICK_EMBLEM_DIAMETER = 54;
export const QUICK_EMBLEM_RADIUS = QUICK_EMBLEM_DIAMETER / 2;
export const QUICK_EMBLEM_PAD = 16;
export const QUICK_TEXT_GAP = 16;
export const QUICK_FOCAL_EMBLEM_DIAMETER = 68;
export const QUICK_FOCAL_RIGHT_PAD = 18;
export const QUICK_FOCAL_TEXT_PAD = 22;
export const QUICK_FOCAL_TEXT_GAP = 18;

export type QuickPrintHeaderLayout = {
  hasMerchantEmblem: boolean;
  merchantCenterX: number | null;
  kanjoCenterX: number;
  kanjoDiameter: number;
  textX: number;
  textWidth: number;
};

/** Resolves the single-brand (no logo) or symmetric dual-brand masthead boxes. */
export function quickPrintHeaderLayout(options: {
  dualLogo: boolean;
  left: number;
  width: number;
}): QuickPrintHeaderLayout {
  const rightEdge = options.left + options.width;

  if (!options.dualLogo) {
    const radius = QUICK_FOCAL_EMBLEM_DIAMETER / 2;
    const kanjoCenterX = rightEdge - QUICK_FOCAL_RIGHT_PAD - radius;
    const textX = options.left + QUICK_FOCAL_TEXT_PAD;
    const textEnd = kanjoCenterX - radius - QUICK_FOCAL_TEXT_GAP;
    return {
      hasMerchantEmblem: false,
      merchantCenterX: null,
      kanjoCenterX,
      kanjoDiameter: QUICK_FOCAL_EMBLEM_DIAMETER,
      textX,
      textWidth: textEnd - textX,
    };
  }

  const merchantCenterX = options.left + QUICK_EMBLEM_PAD + QUICK_EMBLEM_RADIUS;
  const kanjoCenterX = rightEdge - QUICK_EMBLEM_PAD - QUICK_EMBLEM_RADIUS;
  const textX = merchantCenterX + QUICK_EMBLEM_RADIUS + QUICK_TEXT_GAP;
  const textEnd = kanjoCenterX - QUICK_EMBLEM_RADIUS - QUICK_TEXT_GAP;
  return {
    hasMerchantEmblem: true,
    merchantCenterX,
    kanjoCenterX,
    kanjoDiameter: QUICK_EMBLEM_DIAMETER,
    textX,
    textWidth: textEnd - textX,
  };
}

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
