import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "../load-ts.mjs";

const sync = loadTsModule(
  path.join(projectRoot, "scripts/lib/catalog/incremental-sync.ts"),
);
const remap = loadTsModule(
  path.join(projectRoot, "scripts/lib/catalog/variant-remap.ts"),
);

const liveMerchants = [
  { id: "m-afcc580c", name: "بشاميل افندى", vendor_type_id: 1, vendor_type: "مطعم" },
  { id: "KJ-F624CD", name: "WROOD cosmetics", vendor_type_id: 13, vendor_type: "مستحضرات التجميل" },
];

test("maps phantom merchants from task names when unique", () => {
  const v1 = {
    merchants: [],
    tasks: [
      { merchantId: "KJ-MHW6HJ", name: "بشاميل افندى" },
      { merchantId: "KJ-G9F8E9", name: "WROOD cosmetics" },
      { merchantId: "KJ-XX0000", name: "غير موجود" },
    ],
    merchant_products: [
      { _id: "p1", merchantId: "KJ-MHW6HJ" },
      { _id: "p2", merchantId: "KJ-G9F8E9" },
      { _id: "p3", merchantId: "KJ-XX0000" },
    ],
  };
  const phantom = sync.resolvePhantomMerchants(v1, liveMerchants);
  assert.equal(phantom.get("KJ-MHW6HJ"), "m-afcc580c");
  assert.equal(phantom.get("KJ-G9F8E9"), "KJ-F624CD");
  assert.equal(phantom.has("KJ-XX0000"), false);
});

test("plans only missing products and skips name/sku/barcode duplicates", () => {
  const liveProducts = [
    { id: "existing", merchant_id: "KJ-F624CD", name: "قديم", normalized_name: "قديم", sku: null, barcode: null },
    { id: "old-1", merchant_id: "KJ-F624CD", name: "امبريال", normalized_name: "امبريال", sku: null, barcode: null },
    { id: "old-2", merchant_id: "KJ-F624CD", name: "عطر", normalized_name: "عطر", sku: "SKU-1", barcode: null },
  ];
  const v1 = {
    merchants: [],
    tasks: [],
    merchant_products: [
      { _id: "existing", merchantId: "KJ-F624CD", name_ar: "جديد" },
      { _id: "dup-name", merchantId: "KJ-F624CD", name_ar: "امبريال" },
      { _id: "dup-sku", merchantId: "KJ-F624CD", name_ar: "اسم مختلف", sku: "sku-1" },
      { _id: "deleted", merchantId: "KJ-F624CD", name_ar: "محذوف", isDeleted: true },
      { _id: "fresh", merchantId: "KJ-F624CD", name_ar: "منتج جديد", createdAt: "2026-11-01T00:00:00.000Z" },
      { _id: "fresh", merchantId: "KJ-F624CD", name_ar: "مكرر" },
    ],
  };
  const planned = sync.planInserts(v1, liveProducts, liveMerchants, new Map());
  assert.deepEqual(
    planned.map((entry) => entry.source._id),
    ["fresh"],
  );
});

test("resolves taxonomy inside the mapped merchant scope only", () => {
  const taxonomyRows = [
    { id: "tax-rest", vendor_type_id: 1, numeric_id: 4, name_ar: "ساندوتشات", name_en: "Sandwiches" },
    { id: "tax-pharm", vendor_type_id: 3, numeric_id: 26, name_ar: "مستلزمات", name_en: "Supplies" },
    { id: "tax-pharm-2", vendor_type_id: 3, numeric_id: 27, name_ar: "أخرى", name_en: "Other" },
  ];
  const byNumeric = sync.buildTaxonomyIndex(taxonomyRows);
  const scopeMap = sync.buildScopeMap();

  assert.deepEqual(
    sync.resolveTaxonomy(
      { kanjo_category_ids: [26] },
      3,
      scopeMap,
      byNumeric,
    ),
    { taxonomy_category_id: "tax-pharm", category_key: "3-26" },
  );

  assert.equal(
    sync.resolveTaxonomy({ kanjo_category_ids: [26] }, 1, scopeMap, byNumeric),
    null,
  );

  assert.equal(
    sync.resolveTaxonomy(
      { kanjo_category_ids: [26, 27] },
      3,
      scopeMap,
      byNumeric,
    ),
    null,
  );
});

test("maps variable labels and keeps unmapped labels", () => {
  const dictionary = {
    options: [
      { variantId: 1, optionId: 1, nameAr: "صغير", nameEn: "" },
      { variantId: 1, optionId: 2, nameAr: "وسط", nameEn: "" },
      { variantId: 3, optionId: 45, nameAr: "فرنساوي", nameEn: "" },
    ],
    groupNames: new Map(),
  };
  const phrases = remap.buildPhrases(dictionary);
  const context = { productName: "فطيرة", vendorTypeId: 1, categoryName: "فطائر" };

  const mapped = sync.buildMappedAttributes(
    {
      product_type: "variable",
      variations: [
        { name: "صغير", price: 25, image_url: "img" },
        { name: "باكيت 24قطعه", price: 30, image_url: "" },
      ],
    },
    dictionary,
    phrases,
    context,
  );
  assert.equal(mapped.length, 2);
  assert.deepEqual(mapped[0], {
    image_url: "img",
    variantLabel: "صغير",
    price_minor: 2500,
    variantId: 1,
    optionIds: [1],
  });
  assert.deepEqual(mapped[1], {
    image_url: "",
    variantLabel: "باكيت 24قطعه",
    price_minor: 3000,
    variantId: null,
    optionIds: [],
  });

  const simple = sync.buildMappedAttributes(
    { product_type: "simple", variations: [{ name: "صغير", price: 1 }] },
    dictionary,
    phrases,
    context,
  );
  assert.deepEqual(simple, []);
});

test("builds catalog rows with default blank state and null taxonomy fallback", () => {
  const planned = {
    source: {
      _id: "p1",
      merchantId: "KJ-F624CD",
      name_ar: "امبريال",
      description_ar: "وصف",
      base_price: 150,
      product_type: "simple",
      status: "done",
      createdBy: "سارة",
      createdAt: { _seconds: 100, _nanoseconds: 0 },
      updatedAt: "2026-11-16T07:29:08.906Z",
    },
    merchantId: "KJ-F624CD",
    sourceMerchantId: "KJ-F624CD",
  };
  const row = sync.buildCatalogProduct(
    planned,
    liveMerchants[1],
    null,
    [],
  );
  assert.equal(row.id, "p1");
  assert.equal(row.normalized_name, "امبريال");
  assert.equal(row.vendor_type_id, 13);
  assert.equal(row.taxonomy_category_id, null);
  assert.equal(row.category_key, null);
  assert.equal(row.price_minor, 15000);
  assert.equal(row.state, "completed");
  assert.equal(row.entered_by_name, "سارة");
  assert.equal(row.created_by, null);
  assert.deepEqual(row.qa_metadata, {});
});

test("plans the three missing profiles from phantom task data", () => {
  const v1 = {
    merchants: [],
    merchant_products: [],
    tasks: [
      {
        merchantId: "KJ-G9F8E9",
        address: "دسوق شارع الموقف القديم",
        vipPreContract: true,
        updatedAt: "2026-11-26T14:35:58.977Z",
      },
      { merchantId: "KJ-MHW6HJ", updatedAt: "2026-12-02T20:47:03.546Z" },
    ],
  };
  const phantom = new Map([
    ["KJ-MHW6HJ", "m-afcc580c"],
    ["KJ-G9F8E9", "KJ-F624CD"],
  ]);
  const profiles = sync.planProfileBackfills(
    v1,
    new Set(["KJ-BAF6E4"]),
    ["m-afcc580c", "KJ-BAF6E4", "KJ-F624CD"],
    phantom,
  );
  assert.deepEqual(
    profiles.map((p) => p.merchant_id),
    ["m-afcc580c", "KJ-F624CD"],
  );
  const cosmetic = profiles.find((p) => p.merchant_id === "KJ-F624CD");
  assert.equal(cosmetic.actual_address, "دسوق شارع الموقف القديم");
  assert.equal(cosmetic.vip_menu, true);
  assert.equal(cosmetic.updated_at, "2026-11-26T14:35:58.977Z");
  const blank = profiles.find((p) => p.merchant_id === "m-afcc580c");
  assert.equal(blank.actual_address, "غير مسجل");
  assert.equal(blank.vip_menu, false);
});
