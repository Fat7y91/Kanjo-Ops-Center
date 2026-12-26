import "server-only";

import { isMissingSchemaObject } from "@/lib/db/supabase/errors";
import { getSupabaseServerClient } from "@/lib/db/supabase/server";

import { partyKey } from "./orders-import";
import {
  buildMerchantRoster,
  type MerchantRosterRow,
} from "./merchant-roster";
import type { CourierOption, CouponOption, MerchantOption } from "./types";

const READ_TIMEOUT_MS = 6_000;

type CourierRow = {
  id: string;
  display_name: string;
  active: boolean;
};

type CouponOptionRow = {
  id: string;
  code: string;
  coupon_type: CouponOption["couponType"];
  active: boolean;
};

/**
 * Tier 4 option lookups for the blind-entry form.
 *
 * The logger picks a courier, a merchant and (optionally) a coupon by name; it
 * never sees a money figure. These reads return only the label fields the
 * comboboxes render, so the blind-entry surface cannot pull a cost or split
 * through the option list.
 */

export async function listCouriers(): Promise<CourierOption[]> {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .schema("app")
    .from("couriers")
    .select("id,display_name,active")
    .eq("active", true)
    .order("display_name", { ascending: true })
    .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));

  if (error && isMissingSchemaObject(error)) return [];
  if (error) throw error;

  return ((data ?? []) as unknown as CourierRow[]).map((row) => ({
    id: row.id,
    displayName: row.display_name?.trim() || "مندوب",
    active: row.active,
  }));
}

/**
 * Every courier that may appear in a historical CSV, active or suspended.
 *
 * The import roster is a name→id lookup, not a picker: a suspended partner
 * stops earning a plan, but rows from before the suspension must still resolve
 * to the same record instead of being re-created as a duplicate placeholder.
 */
async function listAllCouriersForRoster(): Promise<CourierRow[]> {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .schema("app")
    .from("couriers")
    .select("id,display_name,active")
    .order("display_name", { ascending: true })
    .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));

  if (error && isMissingSchemaObject(error)) return [];
  if (error) throw error;

  return ((data ?? []) as unknown as CourierRow[]).map((row) => ({
    id: row.id,
    display_name: row.display_name?.trim() || "مندوب",
    active: row.active,
  }));
}

/**
 * Every merchant that may appear in a historical CSV, archived ones excluded.
 *
 * Carries the contract columns the roster needs to pick a canonical row when a
 * name was entered more than once (a stale zero-rate duplicate next to the
 * signed contract). Ordering by id would otherwise pick the duplicate and post
 * the order — and its commission — to the wrong counterparty.
 */
async function listMerchantsForRoster(): Promise<MerchantRosterRow[]> {
  const client = getSupabaseServerClient();
  const pageSize = 1000;
  const all: MerchantRosterRow[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client
      .schema("app")
      .from("merchants")
      .select("id,name,contract_state,agreed_commission,target_commission,normalized_name")
      .is("archived_at", null)
      .order("name", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1)
      .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));

    if (error) {
      if (isMissingSchemaObject(error)) return all;
      throw error;
    }

    const rows = (data ?? []) as unknown as MerchantRosterRow[];
    all.push(...rows);
    if (rows.length < pageSize) break;
  }

  return all;
}

/**
 * Can two roster keys never resolve to the same id? They must not: a single
 * name maps to a single merchant. The canonical-row selection lives in
 * `merchant-roster.ts` so it can be unit-tested without the database.
 */
export async function listMerchantOptions(): Promise<MerchantOption[]> {
  const rows = await listMerchantsForRoster();
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

export async function listCouponOptions(): Promise<CouponOption[]> {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .schema("app")
    .from("coupons")
    .select("id,code,coupon_type,active")
    .eq("active", true)
    .order("code", { ascending: true })
    .limit(1000)
    .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));

  if (error && isMissingSchemaObject(error)) return [];
  if (error) throw error;

  return ((data ?? []) as unknown as CouponOptionRow[]).map((row) => ({
    id: row.id,
    code: row.code,
    couponType: row.coupon_type,
    active: row.active,
  }));
}

/**
 * Name-keyed roster for the bulk order import.
 *
 * A CSV names its parties, not their ids, so the importer matches on the same
 * normalised key it derives from the file. Merchant names are unique per book;
 * courier display names are the only human label the export carries. A
 * collision keeps the first row and is otherwise harmless, because the import
 * reports any row that resolves to an unknown party instead of guessing.
 */
export async function loadImportRoster(): Promise<{
  merchants: Map<string, string>;
  couriers: Map<string, string>;
}> {
  const [merchants, couriers] = await Promise.all([
    listMerchantsForRoster(),
    listAllCouriersForRoster(),
  ]);

  const merchantMap = buildMerchantRoster(merchants);

  const courierMap = new Map<string, string>();
  for (const courier of couriers) {
    const key = partyKey(courier.display_name);
    if (key && !courierMap.has(key)) courierMap.set(key, courier.id);
  }

  return { merchants: merchantMap, couriers: courierMap };
}
