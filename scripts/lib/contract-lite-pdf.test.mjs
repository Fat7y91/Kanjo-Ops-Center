import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const { renderContractPdf } = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/render.ts"),
);
const { liteClauses } = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/lite-body.ts"),
);
const common = loadTsModule(
  path.join(projectRoot, "src/lib/contracts/render/pdf/lite-common.ts"),
);
const names = loadTsModule(
  path.join(projectRoot, "src/lib/exports/file-names.ts"),
);

const { PDFDocument } = await import("pdf-lib");

const LONG_NAME =
  "مؤسسة النور للحلويات الشرقية والغربية والتوريدات الغذائية المتكاملة فرع طنطا الرئيسي";
const LONG_ADDRESS =
  "شارع الجيش بجوار مسجد السيد البدوي من شارع المديرية قسم أول طنطا محافظة الغربية الدور الثالث علوي";

function liteInput(overrides = {}) {
  return {
    merchantId: "m-1",
    merchantName: LONG_NAME,
    businessType: "متجر حلويات",
    reference: "CTR-2026-A1B2C3",
    templateMode: "lite_one_page",
    effectiveDate: "2026-12-02T10:00:00.000Z",
    category: "حلويات",
    displayRate: 12.5,
    baseCommission: 12.5,
    exceptions: [],
    achievedPercent: 12.5,
    financialSpecialException: "",
    jurisdictionClause: "",
    contactName: "محمد أحمد عبد الرحمن",
    contactPhone: "01012345678",
    address: LONG_ADDRESS,
    legalName: LONG_NAME,
    commercialRegisterNo: "٣٠٨٢٣٤",
    taxCardNo: "٧٨٣-٤١٠-٨٥٩",
    legalRepresentativeName: "محمد أحمد عبد الرحمن السيد",
    legalRepresentativeTitle: "صاحب النشاط والمدير المسؤول",
    legalRepresentativeNationalId: "٢٩٠١٠١١٢٣٤٥٦٧",
    legalAddress: LONG_ADDRESS,
    ...overrides,
  };
}

test("lite contract renders exactly one A4 page", async () => {
  const bytes = await renderContractPdf(liteInput());
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);

  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 1, `unexpected width ${width}`);
  assert.ok(Math.abs(height - 841.89) < 1, `unexpected height ${height}`);

  const title = doc.getTitle() ?? "";
  assert.match(title, /^اتفاقية تعاون تجاري/);
  assert.ok(title.endsWith(".pdf"), `title should name a PDF: ${title}`);
  assert.doesNotMatch(
    title,
    /مبسّط|مبسط|مختصر|تطميني|صفحة واحدة/,
    `title leaks internal lite wording: ${title}`,
  );
});

test("lite contract stays one page with maximum-length legal identity", async () => {
  const bytes = await renderContractPdf(
    liteInput({
      merchantName: `${LONG_NAME} ${LONG_NAME}`,
      legalName: `${LONG_NAME} ${LONG_NAME} ${LONG_NAME}`,
      legalAddress: `${LONG_ADDRESS} ${LONG_ADDRESS}`,
      address: `${LONG_ADDRESS} ${LONG_ADDRESS}`,
      reference: "CTR-2026-VERY-LONG-REFERENCE-ABCDEF",
    }),
  );
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
});

test("contract pdf filenames name the chosen version and date", () => {
  const at = new Date("2026-12-02T12:00:00.000Z");
  assert.equal(
    names.contractPdfFileBase("full", "حلواني الصردي", at),
    "عقد شراكة - حلواني الصردي - 02-12-2026",
  );
  assert.equal(
    names.contractPdfFileBase("lite_one_page", "حلواني الصردي", at),
    "اتفاقية تعاون تجاري - حلواني الصردي - 02-12-2026",
  );
});

test("lite date and phone keep day-first order and unbroken digits", () => {
  assert.equal(common.liteDate("2026-11-28T10:00:00.000Z"), "٢٨ / ١١ / ٢٠٢٦");
  assert.equal(
    common.liteDateIsolated("2026-11-28T10:00:00.000Z"),
    "\u202D٢٨ / ١١ / ٢٠٢٦\u202C",
  );
  assert.equal(common.litePhone("0122 007-3034"), "\u206601220073034\u2069");
  assert.equal(common.liteFileDate("2026-11-28T10:00:00.000Z"), "28-11-2026");
});

test("lite clauses are exactly the five reassuring clauses with the rate", () => {
  const clauses = liteClauses(12.5);
  assert.equal(clauses.length, 5);
  assert.match(clauses[0].title, /نطاق التعاون والاستقلالية/);
  assert.match(clauses[1].title, /مقابل خدمات المنصة والتشغيل/);
  assert.match(clauses[1].body, /12\.5%/);
  assert.match(clauses[2].title, /ضمان مستحقات التاجر/);
  assert.match(clauses[3].title, /جودة الطلبات/);
  assert.match(clauses[4].title, /مدة الاتفاقية وحرية الإنهاء/);
  for (const clause of clauses) {
    assert.ok(!clause.title.includes("كانجو"), `${clause.title} uses informal brand`);
    assert.ok(!clause.body.includes("كانجو"), `${clause.title} uses informal brand`);
  }
});
