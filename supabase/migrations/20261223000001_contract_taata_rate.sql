begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Align طأطأ with its signed contract rate.
 *
 * The merchant row drifted to 12% while every signed decision recorded in
 * `app.visit_reports` carries 15%. The soft-delete repair reissued the missing
 * signed contract from the stale row, so the register and the paperwork showed
 * 12%. This reconciles the merchant and its active signed contract back to the
 * last signed decision (15%), which is the negotiated fact.
 *
 * Re-runnable: the rate is read from the latest signed decision, and the update
 * only writes when the stored value differs.
 * ───────────────────────────────────────────────────────────────────────── */

do $$
declare
  target_merchant constant text := 'KJ-9W52UM';
  signed_rate     numeric(6, 2);
begin
  select vr.agreed_commission
    into signed_rate
    from app.visit_reports vr
   where vr.merchant_id = target_merchant
     and vr.outcome = 'signed_contract'
     and vr.agreed_commission is not null
   order by vr.created_at desc
   limit 1;

  if signed_rate is null then
    return;
  end if;

  update app.merchants
     set agreed_commission = signed_rate,
         updated_at        = now()
   where id = target_merchant
     and agreed_commission is distinct from signed_rate;

  update app.contracts c
     set body = 'عقد مُعتمد من ملف التاجر بنسبة عمولة ' || signed_rate || '%.'
   where c.merchant_id = target_merchant
     and c.deleted_at is null
     and c.status = 'signed';

  insert into app.contract_section_overrides (contract_id, section_key, content)
  select c.id, 'commission_base', jsonb_build_object('rate', signed_rate)
    from app.contracts c
   where c.merchant_id = target_merchant
     and c.deleted_at is null
     and c.status = 'signed'
  on conflict (contract_id, section_key) do update
    set content = excluded.content;
end;
$$;

commit;
