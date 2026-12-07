/**
 * Guards the bank-exclusive operational rules and the coupon per-order cap.
 *
 * The PO's requirements are strict: daily operations must settle the EGP bank
 * account only, the SAR account must never be touched by a manual movement, and
 * a percentage coupon's discount must be clamped to its absolute per-order cap
 * before the funding split. These are enforced in SQL; this test pins the SQL
 * so a future edit cannot quietly drop a guard.
 *
 * Usage:
 *   node --test scripts/lib/bank-exclusive-rules.test.mjs
 */

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationsDir = path.join(root, "supabase/migrations");

function migrationSql() {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(path.join(migrationsDir, name), "utf8"))
    .join("\n");
}

const strip = (sql) =>
  sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");

/** The most recent definition of a function wins across the migration set. */
function lastFunctionBody(sql, name) {
  const marker = `create or replace function app.${name}(`;
  let last = "";
  let index = sql.indexOf(marker);
  while (index !== -1) {
    // The body may be wrapped in `$$ … $$` or the named `$function$ … $function$`.
    const dollar = /\$([a-z_]*)\$/g;
    dollar.lastIndex = index;
    const open = dollar.exec(sql);
    let body = "";
    if (open) {
      const tag = open[0];
      const bodyStart = open.index + tag.length;
      const bodyEnd = sql.indexOf(tag, bodyStart);
      if (bodyEnd !== -1) body = sql.slice(bodyStart, bodyEnd);
      index = bodyEnd === -1 ? -1 : sql.indexOf(marker, bodyEnd + tag.length);
    } else {
      index = sql.indexOf(marker, index + marker.length);
    }
    if (!body) continue;
    last = body;
  }
  return last;
}

test("post_settlement posts to the EGP bank account", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_settlement");
  assert.match(body, /system_account\('1000'\)/);
  assert.doesNotMatch(body, /system_account\('1000-SAR'\)/);
});

test("post_settlement rejects non-EGP party accounts", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_settlement");
  assert.match(body, /SETTLEMENT_EGP_ONLY/);
  assert.match(body, /acct\.currency\s*<>\s*'EGP'/);
});

test("post_partial_settlement posts to the EGP bank account", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_partial_settlement");
  assert.match(body, /system_account\('1000'\)/);
  assert.doesNotMatch(body, /system_account\('1000-SAR'\)/);
});

test("post_partial_settlement rejects non-EGP party accounts", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_partial_settlement");
  assert.match(body, /SETTLEMENT_EGP_ONLY/);
  assert.match(body, /acct\.currency\s*<>\s*'EGP'/);
});

test("settlement direction follows the party balance sign", () => {
  for (const name of ["post_settlement", "post_partial_settlement"]) {
    const body = lastFunctionBody(strip(migrationSql()), name);
    // Credit balance (Kanjo owes): debit the party, credit the bank.
    const payable = body.indexOf("if bal < 0 then");
    assert.ok(payable !== -1, `${name} must branch on the balance sign`);
    // Debit balance (party owes): debit the bank, credit the receivable.
    assert.match(body, /تحصيل/, `${name} must have a collection branch`);
  }
});

test("manual adjustments never touch a bank account", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_manual_adjustment");
  assert.doesNotMatch(body, /system_account\('1000'\)/);
  assert.doesNotMatch(body, /system_account\('1000-SAR'\)/);
  assert.match(body, /system_account\('5110'\)|'5110'/);
  assert.match(body, /system_account\('5210'\)|'5210'/);
  assert.match(body, /system_account\('4900'\)|'4900'/);
});

test("post_bank_movement rejects non-EGP bank accounts", () => {
  const body = lastFunctionBody(strip(migrationSql()), "post_bank_movement");
  assert.match(body, /BANK_MOVEMENT_EGP_ONLY/);
  assert.match(body, /acct\.currency\s*<>\s*'EGP'/);
});

test("operation_freeze_amounts clamps to max_discount_minor before split", () => {
  const body = lastFunctionBody(strip(migrationSql()), "operation_freeze_amounts");
  assert.match(body, /max_discount_minor/);
  assert.match(body, /if\s+c_max\s+is\s+not\s+null\s+and\s+base_minor\s*>\s*c_max/);
  // The clamp must happen before the platform/vendor split is derived.
  const clampAt = body.indexOf("base_minor := c_max");
  const splitAt = body.indexOf("platform_share :=");
  assert.ok(clampAt !== -1 && splitAt !== -1 && clampAt < splitAt);
});

test("coupons table carries a max_discount_minor column", () => {
  assert.match(
    strip(migrationSql()),
    /add column if not exists max_discount_minor bigint/,
  );
});
