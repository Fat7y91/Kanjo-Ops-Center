begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Saudi account (`SAR`) reconciliation with the `Kanjo App` sheet.
 *
 * The imported ledger was missing the two late rounds per founder — the
 * November remainder (`باقي دفعة نوفمبر`, 200 each) and December
 * (`دفعة ديسمبر`, 1,500 each) — plus a handful of November/December operating
 * expenses. This migration inserts only the gaps, guarded by natural keys so a
 * re-run is a no-op (`capital_deposits` has no unique key to lean on).
 *
 * Deposits are created `pending` (the decide trigger refuses any other INSERT
 * status) and then approved through the normal path, so the bank control
 * account `1000-SAR` and equity `3000` stay balanced. Expenses land directly in
 * `app.expenses`, which the SAR statement reads analytically.
 *
 * Reviewers cannot approve their own deposit, so Dr.Ahmed Fathi reviews every
 * founder's rows and Ahmed Hassan reviews Fathi's rows.
 * ───────────────────────────────────────────────────────────────────────── */

/* ── 1. Missing founder deposits (7 partners × 200 + 1,500) ─────────────── */

do $$
declare
  r        record;
  v_id     uuid;
  v_status app.capital_deposit_status;
  v_acct   uuid := 'bc6a100a-075e-4327-a8f9-1315c3a82767'; -- مصرف الراجحي (SAR)
begin
  for r in
    select *
      from (values
        -- November remainder: 200 each, approved later in November
        ('c8a9128c-6425-4a52-8183-a9c29f0f6059'::uuid, 20000::bigint, '2026-11-30'::date, '7355967'::text,  'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid, 20000::bigint, '2026-11-30'::date, 'GV09Q0'::text,   'باقي دفعة نوفمبر'::text, 'c8a9128c-6425-4a52-8183-a9c29f0f6059'::uuid),
        ('c6617890-2b8f-4482-aa53-3548b1b7db8a'::uuid, 20000::bigint, '2026-11-30'::date, '143275'::text,   'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('d333ce60-f1f4-4488-985e-885a4163dc9e'::uuid, 20000::bigint, '2026-11-30'::date, '2010614'::text,  'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('c61a142d-8aca-4001-b920-49c5391821d5'::uuid, 20000::bigint, '2026-11-30'::date, '1093126'::text,  'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('994b9aec-f3af-4a19-ae71-702f4ff6e31a'::uuid, 20000::bigint, '2026-11-30'::date, '998843'::text,   'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('f0294bd0-55c5-495c-b331-2a07545cebe5'::uuid, 20000::bigint, '2026-11-30'::date, '***'::text,      'باقي دفعة نوفمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        -- December round: 1,500 each
        ('c8a9128c-6425-4a52-8183-a9c29f0f6059'::uuid, 150000::bigint, '2026-12-01'::date, '7073389'::text,  'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid, 150000::bigint, '2026-12-01'::date, 'CANUA1S'::text,  'دفعة ديسمبر'::text, 'c8a9128c-6425-4a52-8183-a9c29f0f6059'::uuid),
        ('c6617890-2b8f-4482-aa53-3548b1b7db8a'::uuid, 150000::bigint, '2026-12-02'::date, '485388'::text,   'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('d333ce60-f1f4-4488-985e-885a4163dc9e'::uuid, 150000::bigint, '2026-12-01'::date, '2587253'::text,  'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('c61a142d-8aca-4001-b920-49c5391821d5'::uuid, 150000::bigint, '2026-12-05'::date, '600115014'::text,'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('994b9aec-f3af-4a19-ae71-702f4ff6e31a'::uuid, 150000::bigint, '2026-12-03'::date, '745008'::text,   'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid),
        ('f0294bd0-55c5-495c-b331-2a07545cebe5'::uuid, 150000::bigint, '2026-12-02'::date, '***'::text,      'دفعة ديسمبر'::text, '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'::uuid)
      ) as t(founder, amount_minor, dep_date, ref, reason, reviewer)
  loop
    select d.id, d.status
      into v_id, v_status
      from app.capital_deposits d
     where d.founder_id = r.founder
       and d.amount_minor = r.amount_minor
       and d.reason = r.reason
       and d.reference_number = r.ref
       and d.currency = 'SAR'
     limit 1;

    if v_id is null then
      insert into app.capital_deposits
        (founder_id, account_id, amount_minor, currency, deposit_date,
         reference_number, reason, status, created_at, note)
      values
        (r.founder, v_acct, r.amount_minor, 'SAR', r.dep_date,
         r.ref, r.reason, 'pending', r.dep_date::timestamptz, '')
      returning id into v_id;
      v_status := 'pending';
    end if;

    if v_status = 'pending' then
      update app.capital_deposits
         set status = 'approved',
             decided_by = r.reviewer,
             decided_at = now()
       where id = v_id;
    end if;
  end loop;
end $$;

/* ── 2. Missing operating expenses (Nov/Dec) ────────────────────────────── */

insert into app.expenses
  (category_id, amount_sar, expense_date, details, reference_number, created_at)
select v.category_id, v.amount_sar, v.expense_date, v.details, v.reference_number,
       v.expense_date::timestamptz
  from (values
    -- البلوجرز وكوبونات الخصم
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 315.99::numeric, '2026-11-19'::date, 'Assem اول دفعة'::text,                    '1216706'::text),
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 400.25::numeric, '2026-11-19'::date, 'مصاريف الاسكيت ولبس الكانجو'::text,       '6869487'::text),
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 421.32::numeric, '2026-11-19'::date, 'مصاريف المصور مع الدرون'::text,           '7153990'::text),
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 605.72::numeric, '2026-11-20'::date, 'الاعلام وفلايرز العروض والسكيت'::text,    '802196903'::text),
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 309.55::numeric, '2026-11-28'::date, 'عاصم الحمضي'::text,                       '5962074'::text),
    ('d9dc048e-8030-40e0-8afd-c965f0956c94'::uuid, 314.67::numeric, '2026-12-04'::date, 'روان البلوجر'::text,                      '50996910'::text),
    -- التسويق كامل
    ('61e6c4d9-1821-45dd-af56-81afb4566d76'::uuid, 1947.93::numeric, '2026-11-30'::date, 'November'::text,                         '4383579'::text),
    -- برمجة الApplication
    ('771a74a4-5684-4f87-821e-4ec96d599083'::uuid, 567.21::numeric, '2026-11-21'::date, 'Fahd Freelance'::text,                   '53851501'::text),
    ('771a74a4-5684-4f87-821e-4ec96d599083'::uuid, 566.41::numeric, '2026-12-05'::date, 'Fahd Freelance'::text,                   '43106661'::text),
    -- مرتبات
    ('c99d0cd7-b8f5-44d5-8e14-45d014a82f7c'::uuid, 561.76::numeric, '2026-11-19'::date, 'عهدة ٤ دليفري'::text,                    '2041090'::text),
    ('c99d0cd7-b8f5-44d5-8e14-45d014a82f7c'::uuid, 278.77::numeric, '2026-11-19'::date, 'عهدة ٢ دليفري'::text,                    '***'::text),
    ('c99d0cd7-b8f5-44d5-8e14-45d014a82f7c'::uuid, 3258.60::numeric, '2026-12-03'::date, 'ديسمبر'::text,                          '6020038'::text),
    ('c99d0cd7-b8f5-44d5-8e14-45d014a82f7c'::uuid, 363.62::numeric, '2026-12-03'::date, 'مرتبات السواقين'::text,                  '1226512'::text),
    ('c99d0cd7-b8f5-44d5-8e14-45d014a82f7c'::uuid, 59.79::numeric, '2026-12-04'::date, 'مرتب الحلبي'::text,                      '90908'::text),
    -- مصروفات تشغيل
    ('5a31c1ce-2583-46df-abd4-a51945b14b7d'::uuid, 379.19::numeric, '2026-11-19'::date, 'مصاريف حانبيه مع الجمل'::text,           '2041090'::text)
  ) as v(category_id, amount_sar, expense_date, details, reference_number)
 where not exists (
   select 1
     from app.expenses e
    where e.category_id = v.category_id
      and e.amount_sar = v.amount_sar
      and e.details = v.details
      and e.reference_number = v.reference_number
 );

commit;
