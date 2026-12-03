import "server-only";

import { actorIdOrNull } from "@/lib/db/actor-id";
import { hasSupabaseConfig } from "@/lib/db/supabase/config";
import {
  isInvalidTextRepresentation,
  isMissingSchemaObject,
  isUniqueViolation,
} from "@/lib/db/supabase/errors";
import { getSupabaseServerClient } from "@/lib/db/supabase/server";

import type {
  Contract,
  ContractDraftInput,
  ContractEditInput,
  ContractStatus,
  ContractTemplateMode,
} from "./types";
import { ContractRepositoryError } from "./errors";
import { contractWriteError } from "./write-errors";
import { CONTRACT_BASE_COLUMNS, CONTRACT_COLUMNS, toContract, type ContractRow } from "./row";

/**
 * Tier 4 repository for `app.contracts` (`20261109000000_contracts.sql`,
 * widened by `20261117000000_contracts_v2.sql`).
 *
 * This is the only module that knows the column names. Reads degrade to an
 * empty register when the migration is not deployed yet, so the page renders
 * its empty state instead of an error; writes stay strict.
 */

const COLUMNS = CONTRACT_COLUMNS;

export { ContractRepositoryError } from "./errors";

export function isContractsDatabaseConfigured(): boolean {
  return hasSupabaseConfig();
}

export async function listContractRows(
  merchantId?: string,
): Promise<Contract[]> {
  if (!isContractsDatabaseConfigured()) return [];

  const client = getSupabaseServerClient();
  const read = async (columns: string, activeOnly: boolean) => {
    let query = client.schema("app").from("contracts").select(columns);
    // Soft-deleted contracts stay for audit but never reach the register.
    if (activeOnly) query = query.is("deleted_at", null);
    if (merchantId) query = query.eq("merchant_id", merchantId);
    return query.order("created_at", { ascending: false }).limit(500);
  };

  let { data, error } = await read(COLUMNS, true);
  // The V2 columns (serial/storage/sha256) may not be deployed yet. Fall back to
  // the pre-V2 projection so real rows still render instead of an empty state.
  // That projection predates `deleted_at`, so it applies no soft-delete filter.
  if (error) {
    if (!isMissingSchemaObject(error)) throw error;
    const fallback = await read(CONTRACT_BASE_COLUMNS, false);
    if (fallback.error) {
      if (isMissingSchemaObject(fallback.error)) return [];
      throw fallback.error;
    }
    data = fallback.data;
    error = null;
  }
  return ((data ?? []) as unknown as ContractRow[]).map(toContract);
}

export async function findContractRow(id: string): Promise<Contract | null> {
  if (!isContractsDatabaseConfigured()) return null;

  const client = getSupabaseServerClient();
  const read = async (columns: string, activeOnly: boolean) => {
    let query = client
      .schema("app")
      .from("contracts")
      .select(columns)
      .eq("id", id);
    if (activeOnly) query = query.is("deleted_at", null);
    return query.maybeSingle();
  };

  let { data, error } = await read(COLUMNS, true);
  if (error) {
    // A malformed id (e.g. a reference in the path instead of a uuid) makes
    // Postgres reject the comparison with `22P02`; that is a missing row, not a
    // server fault, so the caller gets a clean "not found" instead of a 500.
    if (isInvalidTextRepresentation(error)) return null;
    if (!isMissingSchemaObject(error)) throw error;
    const fallback = await read(CONTRACT_BASE_COLUMNS, false);
    if (fallback.error) {
      if (isInvalidTextRepresentation(fallback.error)) return null;
      if (isMissingSchemaObject(fallback.error)) return null;
      throw fallback.error;
    }
    data = fallback.data;
    error = null;
  }
  return data ? toContract(data as unknown as ContractRow) : null;
}

/** `CTR-<year>-<sequence>`; the unique index is the final arbiter under races. */
function reference(): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `CTR-${year}-${suffix}`;
}

export async function insertContractRow(
  input: ContractDraftInput,
  actorId: string | null,
): Promise<Contract> {
  if (!isContractsDatabaseConfigured()) {
    throw new ContractRepositoryError(
      "STORE_UNAVAILABLE",
      "سجل العقود غير مُفعّل على هذا النشر بعد.",
      503,
    );
  }

  const client = getSupabaseServerClient();
  const { data, error } = await client
    .schema("app")
    .from("contracts")
    .insert({
      reference: reference(),
      merchant_id: input.merchantId,
      merchant_name: input.merchantName,
      city_id: input.cityId,
      value_minor: Math.round(input.value * 100),
      currency: input.currency,
      status: "draft",
      body: input.body,
      template_mode: input.templateMode ?? "full",
      drafted_by: actorIdOrNull(actorId),
    })
    .select(CONTRACT_BASE_COLUMNS)
    .single();

  if (error) {
    if (isMissingSchemaObject(error)) {
      throw new ContractRepositoryError(
        "STORE_UNAVAILABLE",
        "سجل العقود غير مُفعّل على هذا النشر بعد.",
        503,
      );
    }
    if (isUniqueViolation(error)) {
      throw new ContractRepositoryError(
        "DUPLICATE_REFERENCE",
        "تعذر توليد رقم عقد فريد. أعد المحاولة.",
        409,
      );
    }
    throw error;
  }
  return toContract(data as unknown as ContractRow);
}

export type ContractPatch = Partial<{
  merchantName: string;
  cityId: string | null;
  valueMinor: number;
  currency: Contract["currency"];
  body: string;
  templateMode: ContractTemplateMode;
}>;

export async function updateContractRow(
  id: string,
  patch: ContractPatch,
  actorId: string | null,
): Promise<Contract | null> {
  if (!isContractsDatabaseConfigured()) {
    throw new ContractRepositoryError(
      "STORE_UNAVAILABLE",
      "سجل العقود غير مُفعّل على هذا النشر بعد.",
      503,
    );
  }

  const client = getSupabaseServerClient();
  const dbPatch: Record<string, unknown> = { edited_by: actorIdOrNull(actorId) };
  if (patch.merchantName !== undefined) dbPatch.merchant_name = patch.merchantName;
  if (patch.cityId !== undefined) dbPatch.city_id = patch.cityId;
  if (patch.valueMinor !== undefined) dbPatch.value_minor = patch.valueMinor;
  if (patch.currency !== undefined) dbPatch.currency = patch.currency;
  if (patch.body !== undefined) dbPatch.body = patch.body;
  if (patch.templateMode !== undefined) dbPatch.template_mode = patch.templateMode;

  const { data, error } = await client
    .schema("app")
    .from("contracts")
    .update(dbPatch)
    .eq("id", id)
    .select(CONTRACT_BASE_COLUMNS)
    .maybeSingle();

  if (error) {
    contractWriteError(error);
  }
  return data ? toContract(data as unknown as ContractRow) : null;
}

export async function setContractStatusRow(
  id: string,
  status: ContractStatus,
  actorId: string | null,
  signatory?: string,
  expectedFrom?: ContractStatus,
): Promise<Contract | null> {
  if (!isContractsDatabaseConfigured()) {
    throw new ContractRepositoryError(
      "STORE_UNAVAILABLE",
      "سجل العقود غير مُفعّل على هذا النشر بعد.",
      503,
    );
  }

  const now = new Date().toISOString();
  const patch =
    status === "signed"
      ? {
          status,
          signed_at: now,
          signed_by: actorIdOrNull(actorId),
          ...(signatory ? { signatory } : {}),
        }
      : status === "cancelled"
        ? { status, cancelled_at: now, cancelled_by: actorIdOrNull(actorId) }
        : { status };

  const client = getSupabaseServerClient();
  let query = client.schema("app").from("contracts").update(patch).eq("id", id);
  // Optimistic concurrency: only advance the row if it is still in the state the
  // caller read. Without this a second click (or an out-of-band edit) races the
  // read→write window and trips the SQL `contracts_terminal_guard` trigger, which
  // surfaced as an opaque 500.
  if (expectedFrom) query = query.eq("status", expectedFrom);
  const { data, error } = await query
    .select(CONTRACT_BASE_COLUMNS)
    .maybeSingle();

  if (error) {
    contractWriteError(error);
  }
  // A guarded update that matched no row means the state moved under us: the id
  // still exists (the caller just read it), so this is a lost update, not a 404.
  if (!data && expectedFrom) {
    throw new ContractRepositoryError(
      "CONTRACT_TRANSITION",
      "تغيّرت حالة العقد أثناء التنفيذ. أعد تحميل السجل ثم حاول مجدداً.",
      409,
    );
  }
  return data ? toContract(data as unknown as ContractRow) : null;
}

/** Hides one contract from the register; the row and its terms remain for audit. */
export async function deleteContractRow(id: string): Promise<boolean> {
  if (!isContractsDatabaseConfigured()) {
    throw new ContractRepositoryError(
      "STORE_UNAVAILABLE",
      "سجل العقود غير مُفعّل على هذا النشر بعد.",
      503,
    );
  }

  const client = getSupabaseServerClient();
  const { error, count } = await client
    .schema("app")
    .from("contracts")
    .update({ deleted_at: new Date().toISOString() }, { count: "exact" })
    .eq("id", id)
    .is("deleted_at", null);

  if (error) contractWriteError(error);
  return (count ?? 0) > 0;
}
