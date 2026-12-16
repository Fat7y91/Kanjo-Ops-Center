/** Plans V1 catalog product inserts and builds V2 rows. */

import { normalizeSearchText } from "../../../src/lib/search/normalize";
import {
  firstText,
  normalizeName,
  pickImage,
  productState,
  qaMetadata,
  text,
  toIso,
  toMinor,
  type JsonObject,
} from "./product-values";
import {
  mapLabel,
  type Dictionary,
  type Phrases,
} from "./variant-remap";
import type { ResolvedTaxonomy } from "./v1-taxonomy";

export type V1Bundle = {
  merchants: JsonObject[];
  merchant_products: JsonObject[];
  tasks: JsonObject[];
};

export type LiveMerchant = {
  id: string;
  name: string;
  vendor_type_id: number | null;
  vendor_type: string;
};

export type LiveProduct = {
  id: string;
  merchant_id: string;
  name: string;
  normalized_name: string;
  sku: string | null;
  barcode: string | null;
};

export type PlannedInsert = {
  source: JsonObject;
  merchantId: string;
  sourceMerchantId: string;
};

export function nameKeys(value: unknown): string[] {
  const name = text(value).trim();
  if (!name) return [];
  return [
    ...new Set([normalizeName(name), normalizeSearchText(name)].filter(Boolean)),
  ];
}

export function resolvePhantomMerchants(
  v1: V1Bundle,
  liveMerchants: readonly LiveMerchant[],
): Map<string, string> {
  const liveIds = new Set(liveMerchants.map((merchant) => merchant.id));
  const byName = new Map<string, Set<string>>();
  for (const merchant of liveMerchants) {
    for (const key of nameKeys(merchant.name)) {
      const bucket = byName.get(key) ?? new Set<string>();
      bucket.add(merchant.id);
      byName.set(key, bucket);
    }
  }
  const tasksByMerchant = new Map<string, JsonObject[]>();
  for (const task of v1.tasks) {
    const merchantId = text(task.merchantId).trim();
    if (!merchantId) continue;
    const bucket = tasksByMerchant.get(merchantId) ?? [];
    bucket.push(task);
    tasksByMerchant.set(merchantId, bucket);
  }
  const phantom = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const product of v1.merchant_products) {
    const sourceMerchantId = text(product.merchantId).trim();
    if (
      !sourceMerchantId ||
      liveIds.has(sourceMerchantId) ||
      phantom.has(sourceMerchantId) ||
      ambiguous.has(sourceMerchantId)
    ) {
      continue;
    }
    const candidates = new Set<string>();
    for (const task of tasksByMerchant.get(sourceMerchantId) ?? []) {
      const name = text(task.name).trim();
      if (!name) continue;
      for (const key of nameKeys(name)) {
        for (const id of byName.get(key) ?? []) candidates.add(id);
      }
    }
    if (candidates.size === 1) {
      phantom.set(sourceMerchantId, [...candidates][0]);
    } else {
      ambiguous.add(sourceMerchantId);
    }
  }
  return phantom;
}

export function planInserts(
  v1: V1Bundle,
  liveProducts: readonly LiveProduct[],
  liveMerchants: readonly LiveMerchant[],
  phantom: ReadonlyMap<string, string>,
): PlannedInsert[] {
  const liveIds = new Set(liveProducts.map((product) => product.id));
  const liveMerchantIds = new Set(liveMerchants.map((merchant) => merchant.id));
  const seenIds = new Set<string>();
  const byName = new Set<string>();
  const bySku = new Set<string>();
  const byBarcode = new Set<string>();
  for (const product of liveProducts) {
    for (const key of new Set([
      ...nameKeys(product.name),
      ...nameKeys(product.normalized_name),
    ])) {
      byName.add(`${product.merchant_id}::${key}`);
    }
    const sku = text(product.sku).trim().toLowerCase();
    if (sku) bySku.add(`${product.merchant_id}::${sku}`);
    const barcode = text(product.barcode).trim().toLowerCase();
    if (barcode) byBarcode.add(`${product.merchant_id}::${barcode}`);
  }

  const ordered = [...v1.merchant_products].sort((left, right) => {
    const leftAt = toIso(left.createdAt) ?? "";
    const rightAt = toIso(right.createdAt) ?? "";
    return (
      leftAt.localeCompare(rightAt) ||
      text(left._id).localeCompare(text(right._id))
    );
  });

  const inserts: PlannedInsert[] = [];
  for (const product of ordered) {
    const id = text(product._id);
    if (!id || liveIds.has(id) || seenIds.has(id)) continue;
    seenIds.add(id);
    if (product.deletedAt || product.isDeleted === true) continue;
    const sourceMerchantId = text(product.merchantId).trim();
    const merchantId = liveMerchantIds.has(sourceMerchantId)
      ? sourceMerchantId
      : phantom.get(sourceMerchantId);
    if (!merchantId) continue;
    const name = firstText(product.name_ar, product.name, product.name_en);
    if (!name) continue;
    const keys = nameKeys(name);
    if (keys.some((key) => byName.has(`${merchantId}::${key}`))) continue;
    const sku = text(product.sku).trim().toLowerCase();
    const barcode = text(product.barcode).trim().toLowerCase();
    if (sku && bySku.has(`${merchantId}::${sku}`)) continue;
    if (barcode && byBarcode.has(`${merchantId}::${barcode}`)) continue;
    for (const key of keys) byName.add(`${merchantId}::${key}`);
    if (sku) bySku.add(`${merchantId}::${sku}`);
    if (barcode) byBarcode.add(`${merchantId}::${barcode}`);
    inserts.push({ source: product, merchantId, sourceMerchantId });
  }
  return inserts;
}

export function buildMappedAttributes(
  product: JsonObject,
  dictionary: Dictionary,
  phrases: Phrases,
  context: { productName: string; vendorTypeId: number | null; categoryName: string },
): JsonObject[] {
  if (text(product.product_type) !== "variable") return [];
  const variations = Array.isArray(product.variations) ? product.variations : [];
  const rows: JsonObject[] = [];
  for (const raw of variations) {
    const variation = (raw ?? {}) as JsonObject;
    const label = firstText(variation.name);
    const base = {
      image_url: text(variation.image_url),
      variantLabel: label,
      price_minor: toMinor(variation.price),
    };
    const mapping = label
      ? mapLabel(
          { label, variantId: null, optionIds: [] },
          dictionary,
          phrases,
          context,
        )
      : null;
    if (mapping && mapping.pairs.length > 0) {
      for (const pair of mapping.pairs) {
        rows.push({
          ...base,
          variantId: pair.variantId,
          optionIds: [pair.optionId],
        });
      }
    } else {
      rows.push({ ...base, variantId: null, optionIds: [] });
    }
  }
  return rows;
}

export function buildCatalogProduct(
  planned: PlannedInsert,
  merchant: LiveMerchant,
  resolved: ResolvedTaxonomy | null,
  attributes: JsonObject[],
): JsonObject {
  const product = planned.source;
  const name = firstText(product.name_ar, product.name, product.name_en);
  const createdAt = toIso(product.createdAt);
  const updatedAt = toIso(product.updatedAt) ?? createdAt;
  const row: JsonObject = {
    id: text(product._id),
    merchant_id: merchant.id,
    name,
    normalized_name: normalizeSearchText(name),
    description: firstText(
      product.description_ar,
      product.description,
      product.description_en,
    ),
    vendor_type_id: merchant.vendor_type_id,
    category_key: resolved?.category_key ?? null,
    taxonomy_category_id: resolved?.taxonomy_category_id ?? null,
    product_type: text(product.product_type) === "variable" ? "variable" : "simple",
    sku: firstText(product.sku) || null,
    barcode: firstText(product.barcode) || null,
    image_data_url: pickImage(product),
    attributes,
    price_minor: toMinor(firstText(product.base_price, product.price)),
    state: productState(product.status),
    review_note: text(product.review_note),
    entered_by_name:
      firstText(product.createdBy, product.added_by, product.addedBy) || null,
    client_product_id: null,
    qa_metadata: qaMetadata(product),
    created_by: null,
  };
  if (createdAt) row.created_at = createdAt;
  if (updatedAt) row.updated_at = updatedAt;
  return row;
}
