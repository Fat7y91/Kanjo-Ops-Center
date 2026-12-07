import { partyKey } from "@/lib/import/csv";

/**
 * A merchant row reduced to the fields the CSV import roster needs to pick a
 * canonical counterparty when a name was entered more than once.
 */
export type MerchantRosterRow = {
  id: string;
  name: string;
  contract_state: string | null;
  agreed_commission: number | string | null;
  target_commission: number | string | null;
  normalized_name: string | null;
};

/**
 * Ranks two same-named merchants so the canonical one wins.
 *
 * A signed contract with a negotiated rate must beat a bare placeholder; the
 * import previously kept the first row by id, which let a stale zero-rate
 * duplicate (`KJ-DQVQW4` شابلن) capture orders meant for the signed contract
 * (`KJ-XVRT4Q`) and post them at 0% commission.
 */
export function merchantRosterRank(row: MerchantRosterRow): number {
  let score = 0;
  if (row.contract_state === "signed_contract") score += 8;
  if (row.agreed_commission != null) score += 4;
  if (Number(row.agreed_commission ?? row.target_commission ?? 0) > 0) score += 2;
  if ((row.normalized_name ?? "").trim() !== "") score += 1;
  return score;
}

/**
 * Name-keyed map of merchant name → id, keeping the canonical row per name.
 *
 * The first occurrence seeds a key; a later row replaces it only when it ranks
 * strictly higher, so ties keep roster order (already deterministic by name,id)
 * and a duplicate can never silently steal the order.
 */
export function buildMerchantRoster(
  rows: readonly MerchantRosterRow[],
): Map<string, string> {
  const map = new Map<string, string>();
  const rank = new Map<string, number>();
  for (const row of rows) {
    const key = partyKey(row.name);
    if (!key) continue;
    const score = merchantRosterRank(row);
    const previous = rank.get(key);
    if (previous == null || score > previous) {
      map.set(key, row.id);
      rank.set(key, score);
    }
  }
  return map;
}
