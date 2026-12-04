begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Contract soft-delete + re-sign repair.
 *
 * Deleting a contract used to remove the row outright (or leave a hidden
 * terminal row). A later re-sign then matched that same row instead of issuing
 * new paperwork, so a freshly signed merchant could disappear from the register.
 *
 * Deletion is now a soft delete: the row is stamped with `deleted_at` and kept
 * for the audit trail, while every register read only returns rows where
 * `deleted_at is null`. Re-signing therefore never reuses a deleted or cancelled
 * row; it always inserts a new signed contract.
 *
 * The data repair below closes the existing gap: any merchant recorded as
 * `signed_contract` that has no visible signed contract gets fresh paperwork
 * carrying its negotiated rate, so it appears immediately in سجل العقود.
 *
 * Re-runnable: guarded `add column if not exists`, `create index if not exists`,
 * and repair statements keyed on "no active signed contract exists".
 * ───────────────────────────────────────────────────────────────────────── */

alter table app.contracts
  add column if not exists deleted_at timestamptz;

comment on column app.contracts.deleted_at is
  'Soft-delete stamp. A deleted contract is hidden from the register but retained for audit; null means active.';

create index if not exists contracts_active_merchant_idx
  on app.contracts (merchant_id, created_at desc)
  where deleted_at is null;

create index if not exists contracts_active_status_idx
  on app.contracts (status, created_at desc)
  where deleted_at is null;

/* ── Repair: signed merchants whose paperwork is missing/hidden ──────────── */

with target as (
  select m.id,
         m.name,
         m.city_id,
         coalesce(nullif(m.target_commission, 0), m.agreed_commission) as rate
    from app.merchants m
   where m.contract_state = 'signed_contract'
     and not exists (
       select 1
         from app.contracts c
        where c.merchant_id = m.id
          and c.deleted_at is null
          and c.status = 'signed'
     )
),
inserted as (
  insert into app.contracts
    (reference, merchant_id, merchant_name, city_id, value_minor, currency,
     status, signatory, body, template_mode, signed_at)
  select 'CTR-' || to_char(now(), 'YYYY') || '-' ||
         upper(substr(md5(random()::text || clock_timestamp()::text || t.id), 1, 8)),
         t.id,
         t.name,
         t.city_id,
         0,
         'EGP',
         'signed',
         '',
         case when t.rate is not null
              then 'عقد مُعتمد من ملف التاجر بنسبة عمولة ' || t.rate || '%.'
              else 'عقد مُعتمد من ملف التاجر.' end,
         'full',
         now()
    from target t
  returning id, merchant_id
),
aligned as (
  update app.merchants m
     set agreed_commission = t.rate,
         updated_at       = now()
    from inserted i
    join target t on t.id = i.merchant_id
   where m.id = i.merchant_id
     and t.rate is not null
     and m.agreed_commission is distinct from t.rate
  returning m.id
)
insert into app.contract_section_overrides (contract_id, section_key, content)
select i.id, 'commission_base', jsonb_build_object('rate', t.rate)
  from inserted i
  join target t on t.id = i.merchant_id
 where t.rate is not null
on conflict (contract_id, section_key) do update
  set content = excluded.content;

commit;
