/**
 * Incremental V1 → V2 planning entry point.
 *
 * Re-exports the focused planner modules so callers and tests keep one import:
 * v1-taxonomy (scope mapping + resolution), v1-inserts (insert planning + row
 * building), v1-profiles (missing merchant profile backfills).
 */

export {
  SEED_TO_TAXONOMY_SCOPE,
  buildScopeMap,
  buildTaxonomyIndex,
  categoryIds,
  resolveTaxonomy,
  type ResolvedTaxonomy,
  type TaxonomyRow,
} from "./v1-taxonomy";

export {
  buildCatalogProduct,
  buildMappedAttributes,
  nameKeys,
  planInserts,
  resolvePhantomMerchants,
  type LiveMerchant,
  type LiveProduct,
  type PlannedInsert,
  type V1Bundle,
} from "./v1-inserts";

export {
  planProfileBackfills,
  type ProfileInsert,
} from "./v1-profiles";
