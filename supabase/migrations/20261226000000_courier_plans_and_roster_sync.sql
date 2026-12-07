begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Courier profit plans + roster sync (Part 1).
 *
 * Upserts the five production plans with their exact zone rules, then aligns
 * the twelve delivery partners plus three internal test drivers. Plans are
 * keyed by name (the unique key); rules are fully owned by this seed so a
 * re-run reproduces the same pricing table.
 *
 * Couriers are matched by phone first (stable identity) and then by display
 * name. An existing display name is never rewritten because the CSV import
 * matches couriers by name and would otherwise orphan historical rows (the
 * `ي`/`ى` spelling difference alone would miss). A suspended partner is kept
 * in the roster but `active = false`, so lookups still resolve while the
 * roster and plan sums skip them.
 * ───────────────────────────────────────────────────────────────────────── */

/* ── 1. Five plans (header) ─────────────────────────────────────────────── */

insert into app.courier_profit_plans
  (name, is_active, target_period, target_order_count, daily_stipend,
   min_daily_orders_for_stipend)
values
  ('الأساسيين',          true, 'daily', 10, 165.00, 5),
  ('الأساسيين الجدد',    true, 'daily', 10, 100.00, 10),
  ('الاساسيين باليومية', true, 'daily', 10, 100.00, 10),
  ('الشهري',             true, 'daily', 1,  300.00, 1),
  ('الفريلانس',          true, 'daily', 0,  0.00,   1)
on conflict (name) do update
  set is_active = excluded.is_active,
      target_period = excluded.target_period,
      target_order_count = excluded.target_order_count,
      daily_stipend = excluded.daily_stipend,
      min_daily_orders_for_stipend = excluded.min_daily_orders_for_stipend,
      updated_at = now();

/* ── 2. Zone rules (fully owned by this seed: rebuild) ──────────────────── */

delete from app.courier_plan_zone_rules r
 using app.courier_profit_plans p
 where r.plan_id = p.id
   and p.name in (
     'الأساسيين', 'الأساسيين الجدد', 'الاساسيين باليومية', 'الشهري', 'الفريلانس'
   );

insert into app.courier_plan_zone_rules (
  plan_id, priority, zone_name, is_active, calc_method,
  counts_toward_target, same_after_target,
  before_base_amount, before_per_km_rate,
  after_base_amount, after_per_km_rate
)
select
  p.id, v.priority, v.zone_name, true, v.calc_method,
  v.counts_toward_target, v.same_after_target,
  v.before_base_amount, v.before_per_km_rate,
  v.after_base_amount, v.after_per_km_rate
from app.courier_profit_plans p
join (values
  /* الأساسيين — target 10, stipend 165 at >=5 orders */
  ('الأساسيين', 1, 'دسوق',           'flat_per_order', true,  false,  7.00, 0.00, 10.00, 0.00),
  ('الأساسيين', 2, 'دسوق الكبرى',    'base_plus_km',   true,  true,   0.00, 8.00,  0.00, 8.00),
  ('الأساسيين', 3, 'دسوق - نطاق 2',  'base_plus_km',   true,  true,   0.00, 8.00,  0.00, 8.00),
  ('الأساسيين', 4, 'باقي المناطق',   'flat_per_order', true,  false,  7.00, 0.00, 10.00, 0.00),

  /* الأساسيين الجدد — target 10, stipend 100 at >=10 orders */
  ('الأساسيين الجدد', 1, 'دسوق',          'flat_per_order', true,  false, 20.00, 0.00, 30.00, 0.00),
  ('الأساسيين الجدد', 2, 'دسوق الكبرى',   'base_plus_km',   true,  true,  0.00, 8.00,  0.00, 8.00),
  ('الأساسيين الجدد', 3, 'دسوق - نطاق 2', 'base_plus_km',   true,  true,  0.00, 8.00,  0.00, 8.00),
  ('الأساسيين الجدد', 4, 'باقي المناطق',  'flat_per_order', true,  true, 20.00, 0.00, 20.00, 0.00),

  /* الاساسيين باليومية — target 10, stipend 100 at >=10. باقي المناطق is NOT
   * counted toward the target (counts_toward_target = false). */
  ('الاساسيين باليومية', 1, 'دسوق',          'flat_per_order', true,  false, 20.00, 0.00, 10.00, 0.00),
  ('الاساسيين باليومية', 2, 'دسوق - نطاق 2', 'base_plus_km',   true,  true,  0.00, 8.00,  0.00, 8.00),
  ('الاساسيين باليومية', 3, 'باقي المناطق',  'flat_per_order', false, true,  0.00, 0.00,  0.00, 0.00),

  /* الشهري — target 1, stipend 300 */
  ('الشهري', 1, 'دسوق',          'flat_per_order', true, true, 0.00, 0.00, 0.00, 0.00),
  ('الشهري', 2, 'دسوق - نطاق 2', 'base_plus_km',   true, true, 0.00, 8.00, 0.00, 8.00),
  ('الشهري', 3, 'باقي المناطق',  'flat_per_order', true, true, 0.00, 0.00, 0.00, 0.00),

  /* الفريلانس — no stipend, flat 20 in دسوق */
  ('الفريلانس', 1, 'دسوق',          'flat_per_order', true, true, 20.00, 0.00, 20.00, 0.00),
  ('الفريلانس', 2, 'دسوق - نطاق 2', 'base_plus_km',   true, true,  0.00, 8.00,  0.00, 8.00),
  ('الفريلانس', 3, 'باقي المناطق',  'flat_per_order', true, true,  0.00, 0.00,  0.00, 0.00)
) as v(
  plan_name, priority, zone_name, calc_method,
  counts_toward_target, same_after_target,
  before_base_amount, before_per_km_rate,
  after_base_amount, after_per_km_rate
)
on v.plan_name = p.name;

/* ── 3. Couriers (+ test drivers) and plan links ────────────────────────── */

do $$
declare
  r       record;
  v_id    uuid;
  v_plan  uuid;
begin
  for r in
    select *
      from (values
        /* name, phone, active, internal, plan_name, fixed_minor */
        ('يوسف علي',              '01002943739',   true,  false, 'الأساسيين',          null::bigint),
        ('ZEMBAWY',               '+201001234567', true,  true,  null,                 700),
        ('محمد عادل العسكري',     '01039183039',   true,  false, 'الأساسيين الجدد',    null),
        ('احمد عبد المنعم',       '+201003779297', true,  false, 'الأساسيين الجدد',    null),
        ('فتحي جاويش',            '01024062714',   true,  false, 'الأساسيين الجدد',    null),
        ('محمد ابراهيم العبسي',   '01154980436',   true,  false, 'الأساسيين الجدد',    null),
        ('عبد الرحمن الحلبي',     '+201093600008', true,  false, 'الاساسيين باليومية', null),
        ('عبدالرحمن الفخراني',    '01034894418',   true,  false, 'الشهري',             null),
        ('احمد عبد الهادي',       '+201060849234', true,  false, 'الفريلانس',          null),
        ('محمد فهمي',             '01288280124',   true,  false, 'الفريلانس',          null),
        ('عبدالرحمن السنهوري',    '01023740278',   true,  false, 'الفريلانس',          null),
        ('أحمد عطوان',            '01013034531',   false, false, 'الفريلانس',          null),
        /* internal test drivers — flat 15.00 EGP fallback */
        ('test driver 5',         '+201066778899', true,  true,  null,                 1500),
        ('abdelrahman',           '+201043595960', true,  true,  null,                 1500),
        ('TEST DRIVER',           '+201234567890', true,  true,  null,                 1500)
      ) as t(name, phone, active, internal, plan_name, fixed_minor)
  loop
    v_plan := null;
    if r.plan_name is not null then
      select id into v_plan from app.courier_profit_plans where name = r.plan_name;
    end if;

    /* Prefer the phone match (stable), then the display-name match. */
    select c.id
      into v_id
      from app.couriers c
     where (r.phone <> '' and c.phone = r.phone)
        or c.display_name = r.name
     order by (c.phone = r.phone) desc nulls last
     limit 1;

    if v_id is null then
      insert into app.couriers
        (display_name, phone, fixed_profit_per_order_minor, active,
         is_internal_staff, profit_plan_id)
      values
        (r.name, r.phone, coalesce(r.fixed_minor, 700), r.active,
         r.internal, v_plan);
    else
      update app.couriers
         set phone = r.phone,
             fixed_profit_per_order_minor = coalesce(r.fixed_minor, 700),
             active = r.active,
             is_internal_staff = r.internal,
             profit_plan_id = v_plan,
             updated_at = now()
       where id = v_id;
    end if;
  end loop;
end $$;

commit;
