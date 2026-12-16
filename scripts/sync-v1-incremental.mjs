#!/usr/bin/env node
/**
 * Incremental V1 (Firestore `kanjo-desouk`) → V2 (`app` schema) sync.
 *
 * Inserts only V1 catalog products and merchant profile rows that are missing
 * from V2. Existing V2 products, profiles, contracts and financial tables are
 * never updated. Products whose V1 taxonomy cannot be resolved unambiguously
 * are written with a null taxonomy so the deployed classifier can pick them up.
 *
 * Credentials (same resolution as the main ETL):
 *   FIREBASE_SERVICE_ACCOUNT      inline service-account JSON, or
 *   FIREBASE_SERVICE_ACCOUNT_KEY  path to a service-account JSON file.
 *   DATABASE_URL                  Postgres connection string.
 *
 * Usage:
 *   node scripts/sync-v1-incremental.mjs            # dry run
 *   node scripts/sync-v1-incremental.mjs --apply
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import pg from "pg";

import { loadTsModule } from "./lib/load-ts.mjs";

const PROJECT_ID = "kanjo-desouk";
const APPLY = process.argv.includes("--apply");

function loadEnvLocal() {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const raw of readFileSync(path, "utf8").split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      if (!key || process.env[key] !== undefined) continue;
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

function requireEnv(key) {
  const value = process.env[key];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value.trim();
}

function resolveAdminApp() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (inline?.trim()) {
    return initializeApp(
      { credential: cert(JSON.parse(inline)), projectId: PROJECT_ID },
      "sync-v1-incremental",
    );
  }
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (keyPath?.trim()) {
    const abs = resolve(process.cwd(), keyPath.trim());
    if (!existsSync(abs)) {
      throw new Error(`Firebase service account file not found: ${abs}`);
    }
    const json = JSON.parse(readFileSync(abs, "utf8"));
    return initializeApp(
      { credential: cert(json), projectId: PROJECT_ID },
      "sync-v1-incremental",
    );
  }
  throw new Error(
    "Set FIREBASE_SERVICE_ACCOUNT or FIREBASE_SERVICE_ACCOUNT_KEY to read V1.",
  );
}

const PRODUCT_COLUMNS = [
  "id",
  "merchant_id",
  "name",
  "normalized_name",
  "description",
  "vendor_type_id",
  "category_key",
  "taxonomy_category_id",
  "product_type",
  "sku",
  "barcode",
  "image_data_url",
  "attributes",
  "price_minor",
  "state",
  "review_note",
  "entered_by_name",
  "client_product_id",
  "qa_metadata",
  "created_by",
  "created_at",
  "updated_at",
];

const PROFILE_COLUMNS = [
  "merchant_id",
  "actual_address",
  "facebook_url",
  "instagram_url",
  "drive_folder_url",
  "app_published",
  "vip_menu",
  "updated_by",
  "updated_at",
];

function chunks(rows, size = 200) {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

const CAST_COLUMNS = {
  catalog_products: {
    attributes: "jsonb",
    qa_metadata: "jsonb",
    created_at: "timestamptz",
    updated_at: "timestamptz",
  },
  merchant_v1_profiles: {
    updated_at: "timestamptz",
    updated_by: "uuid",
  },
};

async function readCollection(db, name) {
  const snapshot = await db.collection(name).get();
  return snapshot.docs.map((doc) => ({ ...doc.data(), _id: doc.id }));
}

async function insertRows(client, table, columns, rows, castColumns) {
  if (!rows.length) return 0;
  let inserted = 0;
  for (const part of chunks(rows)) {
    const values = [];
    const tuples = [];
    let index = 1;
    for (const row of part) {
      const placeholders = row.map((value, columnIndex) => {
        const column = columns[columnIndex];
        const cast = castColumns[column];
        values.push(value);
        const placeholder = cast ? `$${index}::${cast}` : `$${index}`;
        index += 1;
        return placeholder;
      });
      tuples.push(`(${placeholders.join(", ")})`);
    }
    const sql =
      `insert into app.${table} (${columns.join(", ")}) values ` +
      `${tuples.join(", ")} on conflict do nothing`;
    await client.query(sql, values);
    inserted += part.length;
  }
  return inserted;
}

async function main() {
  loadEnvLocal();
  const planner = loadTsModule(
    resolve(process.cwd(), "scripts/lib/catalog/incremental-sync.ts"),
  );
  const remap = loadTsModule(
    resolve(process.cwd(), "scripts/lib/catalog/variant-remap.ts"),
  );

  const client = new pg.Client({ connectionString: requireEnv("DATABASE_URL") });
  await client.connect();

  try {
    const db = getFirestore(resolveAdminApp());
    const [merchants, merchantProducts, tasks] = await Promise.all([
      readCollection(db, "merchants"),
      readCollection(db, "merchant_products"),
      readCollection(db, "tasks"),
    ]);
    const v1 = {
      merchants,
      merchant_products: merchantProducts,
      tasks,
    };
    console.log(
      `V1: merchants=${merchants.length}, products=${merchantProducts.length}, tasks=${tasks.length}`,
    );

    const liveMerchants = (
      await client.query(
        "select id, name, vendor_type_id, vendor_type from app.merchants",
      )
    ).rows;
    const liveProducts = (
      await client.query(
        "select id, merchant_id, name, normalized_name, sku, barcode from app.catalog_products",
      )
    ).rows;
    const taxonomyRows = (
      await client.query(
        "select id, vendor_type_id, numeric_id, name_ar, name_en from app.taxonomy_categories where source = 'v1'",
      )
    ).rows;
    const liveProfiles = new Set(
      (
        await client.query(
          "select merchant_id from app.merchant_v1_profiles",
        )
      ).rows.map((row) => row.merchant_id),
    );
    const dictionaryRows = (
      await client.query(
        `select a.id as variant_id, a.name_ar, o.id as option_id,
                o.name_ar as option_name_ar, o.name_en as option_name_en
           from app.variant_attributes a
           join app.variant_options o on o.variant_id = a.id
          order by a.id, o.id`,
      )
    ).rows;

    const merchantById = new Map(liveMerchants.map((row) => [row.id, row]));
    const phantom = planner.resolvePhantomMerchants(v1, liveMerchants);
    const inserts = planner.planInserts(
      v1,
      liveProducts,
      liveMerchants,
      phantom,
    );

    const options = dictionaryRows.map((row) => ({
      variantId: Number(row.variant_id),
      optionId: Number(row.option_id),
      nameAr: row.option_name_ar,
      nameEn: row.option_name_en ?? "",
    }));
    const dictionary = {
      options,
      groupNames: new Map(
        dictionaryRows.map((row) => [Number(row.variant_id), row.name_ar]),
      ),
    };
    const phrases = remap.buildPhrases(dictionary);
    const scopeMap = planner.buildScopeMap();
    const taxonomyByNumeric = planner.buildTaxonomyIndex(taxonomyRows);

    const productRows = [];
    const stats = {
      inserts: inserts.length,
      merchants: new Set(),
      resolved: 0,
      nullTaxonomy: 0,
      variable: 0,
      simple: 0,
      attributeRows: 0,
      unmappedLabels: 0,
      perMerchant: {},
    };
    for (const planned of inserts) {
      const merchant = merchantById.get(planned.merchantId);
      if (!merchant) continue;
      const resolved = planner.resolveTaxonomy(
        planned.source,
        merchant.vendor_type_id,
        scopeMap,
        taxonomyByNumeric,
      );
      const attributes = planner.buildMappedAttributes(
        planned.source,
        dictionary,
        phrases,
        {
          productName: String(
            planned.source.name_ar || planned.source.name || "",
          ),
          vendorTypeId: merchant.vendor_type_id,
          categoryName: String(planned.source.category || ""),
        },
      );
      const product = planner.buildCatalogProduct(
        planned,
        merchant,
        resolved,
        attributes,
      );
      productRows.push(
        PRODUCT_COLUMNS.map((column) =>
          column === "attributes" || column === "qa_metadata"
            ? JSON.stringify(product[column] ?? (column === "attributes" ? [] : {}))
            : product[column] ?? null,
        ),
      );
      stats.merchants.add(planned.merchantId);
      if (resolved) stats.resolved += 1;
      else stats.nullTaxonomy += 1;
      if (product.product_type === "variable") stats.variable += 1;
      else stats.simple += 1;
      stats.attributeRows += attributes.length;
      stats.unmappedLabels += attributes.filter(
        (attribute) => attribute.variantId == null,
      ).length;
      stats.perMerchant[planned.merchantId] =
        (stats.perMerchant[planned.merchantId] ?? 0) + 1;
    }

    const profilePlans = planner.planProfileBackfills(
      v1,
      liveProfiles,
      ["m-afcc580c", "KJ-BAF6E4", "KJ-F624CD"],
      phantom,
    );
    const profileRows = profilePlans.map((profile) =>
      PROFILE_COLUMNS.map((column) => profile[column] ?? null),
    );

    console.log(
      `Plan: products=${productRows.length}, merchants=${stats.merchants.size}, ` +
        `resolvedTaxonomy=${stats.resolved}, nullTaxonomy=${stats.nullTaxonomy}, ` +
        `variable=${stats.variable}, simple=${stats.simple}, ` +
        `attributeRows=${stats.attributeRows}, ` +
        `unmappedLabels=${stats.unmappedLabels}, profiles=${profileRows.length}`,
    );
    console.log("Per merchant:", stats.perMerchant);
    console.log("Phantom: ", Object.fromEntries(phantom));
    console.log("Profiles: ", profilePlans);

    if (!APPLY) {
      console.log("Dry run: no writes.");
      return;
    }

    await client.query("begin");
    const insertedProducts = await insertRows(
      client,
      "catalog_products",
      PRODUCT_COLUMNS,
      productRows,
      CAST_COLUMNS.catalog_products,
    );
    const insertedProfiles = await insertRows(
      client,
      "merchant_v1_profiles",
      PROFILE_COLUMNS,
      profileRows,
      CAST_COLUMNS.merchant_v1_profiles,
    );
    await client.query("commit");

    const counts = (
      await client.query(
        `select (select count(*)::int from app.catalog_products) as products,
                (select count(*)::int from app.merchant_v1_profiles) as profiles,
                (select count(*)::int from app.catalog_products where taxonomy_category_id is null) as unclassified`,
      )
    ).rows[0];
    console.log(
      `Applied: attempted products=${insertedProducts} (rows offered, conflicts ignored), ` +
        `profiles=${insertedProfiles}.`,
    );
    console.log("Live counts:", counts);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
