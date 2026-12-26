/** Deterministic V1 taxonomy resolution inside a merchant's vendor scope. */

import type { JsonObject } from "./product-values";
import { text } from "./product-values";

export type TaxonomyRow = {
  id: string;
  vendor_type_id: number | null;
  numeric_id: number | null;
  name_ar: string;
  name_en: string | null;
};

export type ResolvedTaxonomy = {
  taxonomy_category_id: string;
  category_key: string | null;
};

/**
 * Seed vendor-type ids (`src/lib/taxonomy/data.generated.ts` order) mapped onto
 * the `app.vendor_types` numbering used by `taxonomy_categories.vendor_type_id`.
 */
export const SEED_TO_TAXONOMY_SCOPE: Record<number, number> = {
  1: 1,
  2: 4,
  3: 3,
  4: 2,
  5: 15,
  6: 5,
  7: 8,
  8: 14,
  9: 13,
  10: 6,
  11: 12,
  12: 10,
  13: 11,
  14: 9,
  15: 7,
};

export function buildScopeMap(): Map<number, number> {
  return new Map(
    Object.entries(SEED_TO_TAXONOMY_SCOPE).map(([seed, scope]) => [
      Number(seed),
      scope,
    ]),
  );
}

export function categoryIds(product: JsonObject): number[] {
  const ids: number[] = [];
  if (Array.isArray(product.kanjo_category_ids)) {
    for (const raw of product.kanjo_category_ids) {
      const value = Number(raw);
      if (Number.isFinite(value)) ids.push(value);
    }
  }
  const rawCategories = Array.isArray(product.kanjo_categories)
    ? product.kanjo_categories
    : text(product.kanjo_categories)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
  for (const raw of rawCategories) {
    const match = String(raw).match(/^ID:(\d+)/);
    if (match) ids.push(Number(match[1]));
  }
  return [...new Set(ids)];
}

export function buildTaxonomyIndex(
  rows: readonly TaxonomyRow[],
): Map<number, TaxonomyRow[]> {
  const index = new Map<number, TaxonomyRow[]>();
  for (const row of rows) {
    if (row.numeric_id == null) continue;
    const bucket = index.get(row.numeric_id) ?? [];
    bucket.push(row);
    index.set(row.numeric_id, bucket);
  }
  return index;
}

export function resolveTaxonomy(
  product: JsonObject,
  merchantVendorTypeId: number | null,
  scopeMap: ReadonlyMap<number, number>,
  taxonomyByNumeric: ReadonlyMap<number, TaxonomyRow[]>,
): ResolvedTaxonomy | null {
  if (merchantVendorTypeId == null) return null;
  const scope = scopeMap.get(merchantVendorTypeId);
  if (scope == null) return null;
  const hits = new Map<string, TaxonomyRow>();
  for (const id of categoryIds(product)) {
    for (const row of taxonomyByNumeric.get(id) ?? []) {
      if (row.vendor_type_id === scope) hits.set(row.id, row);
    }
  }
  if (hits.size !== 1) return null;
  const row = [...hits.values()][0];
  return {
    taxonomy_category_id: row.id,
    category_key:
      row.numeric_id == null
        ? null
        : `${merchantVendorTypeId}-${row.numeric_id}`,
  };
}
