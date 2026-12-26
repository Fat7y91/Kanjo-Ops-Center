export const QUICK_PRINT_MODES = ["blank", "logo"] as const;
export type QuickPrintMode = (typeof QUICK_PRINT_MODES)[number];

export const DEFAULT_QUICK_PRINT_CATEGORY = "مطعم";
export const QUICK_PRINT_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const QUICK_PRINT_LOGO_MAX_DATA_URI_LENGTH = 2_900_000;
export const QUICK_PRINT_LOGO_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type QuickPrintPayload = {
  mode: QuickPrintMode;
  merchantName: string;
  category: string;
  logoDataUri: string;
};

export type QuickPrintInput = QuickPrintPayload & {
  documentTitle: string;
};

export type QuickPrintVendorOption = {
  id: number;
  nameAr: string;
};
