begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Restore the per-order commission editor's window in the immutability guard.
 *
 * `20261216000000` redefined `operation_log_guard()` for the timestamp heal and
 * dropped the `app.edit_order_commission` branch that `edit_operation_commission`
 * depends on, so that editor has been failing with OPERATION_IMMUTABLE since.
 * This re-adds the branch (commission_percent / commission_minor / merchant_id
 * only, under the transaction-scoped flag) while keeping the journal-link and
 * timestamp-heal allowances.
 * ───────────────────────────────────────────────────────────────────────── */

create or replace function app.operation_log_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE'
     and old.journal_entry_id is null
     and new.journal_entry_id is not null
     and (to_jsonb(old) - 'journal_entry_id') = (to_jsonb(new) - 'journal_entry_id') then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and coalesce(current_setting('app.heal_operation_timestamp', true), 'off') = 'on'
     and (to_jsonb(old) - 'occurred_at' - 'delivered_at')
         = (to_jsonb(new) - 'occurred_at' - 'delivered_at') then
    return new;
  end if;

  /* The per-order commission editor may change only these columns, and only
   * while its transaction-scoped flag is set. */
  if tg_op = 'UPDATE'
     and coalesce(current_setting('app.edit_order_commission', true), '') = 'on'
     and (to_jsonb(old) - 'commission_percent' - 'commission_minor' - 'merchant_id')
       = (to_jsonb(new) - 'commission_percent' - 'commission_minor' - 'merchant_id') then
    return new;
  end if;

  raise exception
    'OPERATION_IMMUTABLE: operations are append-only; log a correcting order instead'
    using errcode = '55000';
end;
$$;

/* ─────────────────────────────────────────────────────────────────────────
 * Merchant collections reconciliation.
 *
 * Brings the merchant ledger (the figure the directory and the approved
 * collections report show) in line with the operational Dashboard, to the
 * piaster, for the merchants that drifted:
 *
 *  1. شابلن — 24 delivered orders were imported against a stale zero-rate
 *     duplicate (`KJ-DQVQW4`) while the signed 15% contract is `KJ-XVRT4Q`.
 *     They are re-pointed to the canonical merchant and re-rated to 15% in
 *     place, so the contract balance becomes 804.89 (was 85.50).
 *
 *  2. كشري هند — 21 orders froze at the old 15% rate before the contract moved
 *     to 5%. Re-rated to 5% so all 30 orders read 165.00 (was 409.80).
 *
 *  3. Legacy pre-Nov-19 opening balances — four merchants carry commission
 *     postings from before V2's import window. A clean Dr receivable / Cr
 *     operational-income entry records the exact difference so each balance
 *     matches the Dashboard: Mr Molten +192.34, توربيد +24.76, دحروج +11.50,
 *     صيدلية د.محمد التهامي +2.37.
 *
 * Per-order edits go through `app.edit_operation_commission`, which rewrites
 * that order's frozen rate, its merchant and its single journal entry without
 * touching any other order. Opening balances go through
 * `app.post_manual_adjustment`. Both functions are the sanctioned correction
 * paths; nothing here mutates the append-only operation log directly.
 *
 * Idempotent: `edit_operation_commission` short-circuits when the rate and
 * merchant already match; each opening-balance entry is skipped when its memo
 * already exists; the two drained duplicates are archived only while they hold
 * no orders. A re-run is a no-op.
 * ───────────────────────────────────────────────────────────────────────── */

do $$
declare
  v_actor  uuid;
  r        record;
  v_acct   uuid;
  v_reason text;
  v_memo   text;

  /* (merchant id, amount in piasters, dashboard label) */
  v_openings constant text[][] := array[
    ['KJ-SE7RS9', '19234', 'Mr Molten'],
    ['KJ-YAJE87', '2476',  'توربيد'],
    ['KJ-Q7CNYA', '1150',  'دحروج'],
    ['KJ-VCZTWS', '237',   'صيدلية د.محمد التهامي']
  ];
  i integer;
begin
  select id into v_actor from app.users order by created_at asc limit 1;

  /* ── 1. شابلن: 15% on the signed contract ─────────────────────────────── */

  for r in
    select o.order_id
      from app.operation_logs o
      join app.merchants m on m.id = o.merchant_id
     where m.name = 'شابلن'
       and (
         o.merchant_id in ('KJ-DQVQW4', 'KJ-J5R4DA')
         or (o.merchant_id = 'KJ-XVRT4Q' and o.commission_percent <> 15)
       )
  loop
    perform app.edit_operation_commission(r.order_id, 15.00, 'KJ-XVRT4Q', v_actor);
  end loop;

  /* ── 2. كشري هند: 5% on every order ───────────────────────────────────── */

  for r in
    select o.order_id
      from app.operation_logs o
     where o.merchant_id = 'KJ-MSJSDC'
       and o.commission_percent <> 5
  loop
    perform app.edit_operation_commission(r.order_id, 5.00, null, v_actor);
  end loop;

  /* ── 3. Legacy opening balances ───────────────────────────────────────── */

  for i in 1 .. array_length(v_openings, 1) loop
    v_reason := 'رصيد افتتاحي — ' || v_openings[i][3];
    v_memo   := 'مكافأة / تسوية: ' || v_reason;

    if exists (select 1 from app.journal_entries where memo = v_memo) then
      continue;
    end if;

    select id into v_acct
      from app.accounts
     where party_type = 'merchant'
       and party_id = v_openings[i][1]
       and code like '2000:%'
     limit 1;

    if v_acct is null then
      raise notice 'opening balance skipped: no 2000 account for %', v_openings[i][1];
      continue;
    end if;

    perform app.post_manual_adjustment(
      v_acct,
      'debit',
      v_openings[i][2]::bigint,
      date '2026-11-18',
      v_reason,
      v_actor
    );
  end loop;

  /* ── 4. Archive the drained stale شابلن duplicates ────────────────────── */

  update app.merchants m
     set archived_at    = now(),
         archive_reason = 'دمج في العقد الموقّع KJ-XVRT4Q (نسخة مكررة بلا عمولات)'
   where m.id in ('KJ-DQVQW4', 'KJ-J5R4DA')
     and m.archived_at is null
     and not exists (
       select 1 from app.operation_logs o where o.merchant_id = m.id
     );
end $$;

commit;
