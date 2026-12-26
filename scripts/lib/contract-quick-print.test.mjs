import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const { quickPrintPayloadSchema, buildQuickPrintInput } = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/quick-print.ts"),
);
const { decodeQuickPrintLogo } = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/quick-print-image.ts"),
);
const { renderQuickPrintContract } = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/quick-print.ts"),
);
const {
  QUICK_HEADER_SUBTITLE,
  QUICK_HEADER_TITLE,
  quickPrintHeaderLayout,
} = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/quick-print-common.ts"),
);

const { PDFDocument } = await import("pdf-lib");

const JPEG_DATA_URI =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";
const PNG_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0Z0AAAAASUVORK5CYII=";
const WEBP_DATA_URI =
  "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";

test("blank mode clears merchant fields and accepts no logo", () => {
  const parsed = quickPrintPayloadSchema.parse({
    mode: "blank",
    merchantName: "اسم",
    category: "مطعم",
    logoDataUri: "",
  });
  const input = buildQuickPrintInput(parsed);
  assert.equal(input.mode, "blank");
  assert.equal(input.merchantName, "");
  assert.equal(input.category, "");
  assert.equal(input.logoDataUri, "");
});

test("logo mode requires merchant name, category and a real logo", () => {
  const missingName = quickPrintPayloadSchema.safeParse({
    mode: "logo",
    merchantName: " ",
    category: "مطعم",
    logoDataUri: JPEG_DATA_URI,
  });
  assert.equal(missingName.success, false);

  const missingCategory = quickPrintPayloadSchema.safeParse({
    mode: "logo",
    merchantName: "تاجر",
    category: "",
    logoDataUri: JPEG_DATA_URI,
  });
  assert.equal(missingCategory.success, false);

  const missingLogo = quickPrintPayloadSchema.safeParse({
    mode: "logo",
    merchantName: "تاجر",
    category: "مطعم",
    logoDataUri: "",
  });
  assert.equal(missingLogo.success, false);
});

test("logo mode rejects spoofed MIME, corrupt base64 and WEBP", () => {
  assert.equal(decodeQuickPrintLogo("data:image/png;base64,bm90dmFsaWQ="), null);
  assert.equal(
    decodeQuickPrintLogo(WEBP_DATA_URI)?.format,
    "webp",
  );

  const spoofed = quickPrintPayloadSchema.safeParse({
    mode: "logo",
    merchantName: "تاجر",
    category: "مطعم",
    logoDataUri: "data:image/png;base64,bm90dmFsaWQ=",
  });
  assert.equal(spoofed.success, false);

  const webp = quickPrintPayloadSchema.safeParse({
    mode: "logo",
    merchantName: "تاجر",
    category: "مطعم",
    logoDataUri: WEBP_DATA_URI,
  });
  assert.equal(webp.success, false);
});

test("logo mode builds a normalized input with JPEG or PNG", () => {
  for (const logoDataUri of [JPEG_DATA_URI, PNG_DATA_URI]) {
    const parsed = quickPrintPayloadSchema.parse({
      mode: "logo",
      merchantName: "  حلواني الصردي ",
      category: "مطعم",
      logoDataUri,
    });
    const input = buildQuickPrintInput(parsed);
    assert.equal(input.mode, "logo");
    assert.equal(input.merchantName, "حلواني الصردي");
    assert.equal(input.category, "مطعم");
    assert.equal(input.logoDataUri, logoDataUri);
  }
});

test("no-logo header is single-brand and uses the official subtitle", () => {
  assert.equal(QUICK_HEADER_TITLE, "اتفاقية تعاون تجاري وتشغيل خدمات التوصيل");
  assert.equal(QUICK_HEADER_SUBTITLE, "منصة «كانچو» للتوصيل والتجارة الإلكترونية");
  assert.ok(!QUICK_HEADER_SUBTITLE.includes("عقد فارغ"));
  assert.ok(!QUICK_HEADER_SUBTITLE.includes("شروط عامة"));
  assert.ok(!QUICK_HEADER_SUBTITLE.includes("يُستكمل"));

  const blank = quickPrintHeaderLayout({ dualLogo: false, left: 34, width: 527 });
  assert.equal(blank.hasMerchantEmblem, false);
  assert.equal(blank.merchantCenterX, null);
  assert.ok(blank.kanjoDiameter > 54);
  assert.ok(blank.textWidth > 380, `text width too narrow: ${blank.textWidth}`);

  const dual = quickPrintHeaderLayout({ dualLogo: true, left: 34, width: 527 });
  assert.equal(dual.hasMerchantEmblem, true);
  assert.ok(dual.merchantCenterX !== null);
  assert.equal(dual.kanjoDiameter, 54);
  assert.ok(blank.textWidth > dual.textWidth);
});

test("blank mode renders exactly one A4 PDF page", async () => {
  const bytes = await renderQuickPrintContract({
    mode: "blank",
    merchantName: "",
    category: "",
    logoDataUri: "",
    documentTitle: "اتفاقية تعاون تجاري - عقد فارغ",
  });
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 1, `unexpected width ${width}`);
  assert.ok(Math.abs(height - 841.89) < 1, `unexpected height ${height}`);
  assert.match(doc.getTitle() ?? "", /عقد فارغ/);
});

test("logo mode renders exactly one A4 PDF page with the merchant logo", async () => {
  const bytes = await renderQuickPrintContract({
    mode: "logo",
    merchantName: "حلواني الصردي",
    category: "مطعم",
    logoDataUri: JPEG_DATA_URI,
    documentTitle: "اتفاقية تعاون تجاري - حلواني الصردي",
  });
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.match(doc.getTitle() ?? "", /حلواني الصردي/);
});
