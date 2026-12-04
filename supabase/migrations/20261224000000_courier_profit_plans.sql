begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Courier profit plans (`خطط الأرباح`).
 *
 * A plan is an auditable pricing model for one group of delivery partners:
 * a target order count, an optional daily stipend, and a set of zone rules
 * that decide what an order pays before and after the target is reached.
 * Orders keep their frozen `courier_cut_minor`; the plan engine recomputes the
 * payable rate from the rules so a change never rewrites history.
 *
 * Two production plans are seeded (`الأساسيين`, `الفريلانس`) and all eight
 * active partners are linked, while ZEMBAWY stays internal and unassigned.
 * ───────────────────────────────────────────────────────────────────────── */

/* ── 1. Tables ──────────────────────────────────────────────────────────── */

create table if not exists app.courier_profit_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  target_period text not null default 'daily',
  target_order_count integer not null default 0,
  daily_stipend numeric(10, 2) not null default 0,
  min_daily_orders_for_stipend integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courier_profit_plans_name_key unique (name),
  constraint courier_profit_plans_name_present check (length(btrim(name)) > 0),
  constraint courier_profit_plans_period_allowed
    check (target_period in ('daily', 'monthly')),
  constraint courier_profit_plans_target_non_negative check (target_order_count >= 0),
  constraint courier_profit_plans_stipend_non_negative check (daily_stipend >= 0),
  constraint courier_profit_plans_min_orders_non_negative
    check (min_daily_orders_for_stipend >= 0)
);

create table if not exists app.courier_plan_zone_rules (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null
    references app.courier_profit_plans (id) on delete cascade,
  priority integer not null default 0,
  zone_name text not null,
  is_active boolean not null default true,
  calc_method text not null,
  counts_toward_target boolean not null default true,
  same_after_target boolean not null default false,
  before_base_amount numeric(10, 2) not null default 0,
  before_per_km_rate numeric(10, 2) not null default 0,
  after_base_amount numeric(10, 2) not null default 0,
  after_per_km_rate numeric(10, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courier_plan_zone_rules_name_present check (length(btrim(zone_name)) > 0),
  constraint courier_plan_zone_rules_method_allowed
    check (calc_method in ('flat_per_order', 'base_plus_km')),
  constraint courier_plan_zone_rules_amounts_non_negative check (
    before_base_amount >= 0 and before_per_km_rate >= 0
    and after_base_amount >= 0 and after_per_km_rate >= 0
  )
);

create index if not exists courier_plan_zone_rules_plan_idx
  on app.courier_plan_zone_rules (plan_id, priority);

comment on table app.courier_profit_plans is
  'Pricing model for a group of couriers: target, stipend and zone rules.';
comment on column app.courier_profit_plans.target_period is
  'daily resets at midnight Africa/Cairo; monthly resets on the 1st (Gregorian).';
comment on column app.courier_profit_plans.daily_stipend is
  'Fixed amount paid once per qualifying Cairo day. 0 = no stipend.';

/* ── 2. Courier link ────────────────────────────────────────────────────── */

alter table app.couriers
  add column if not exists profit_plan_id uuid
    references app.courier_profit_plans (id) on delete set null,
  add column if not exists min_daily_orders_override integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'couriers_min_daily_orders_override_non_negative'
  ) then
    alter table app.couriers
      add constraint couriers_min_daily_orders_override_non_negative
      check (
        min_daily_orders_override is null
        or min_daily_orders_override >= 0
      );
  end if;
end;
$$;

comment on column app.couriers.profit_plan_id is
  'Assigned profit plan. Null falls back to the CSV courier fee.';
comment on column app.couriers.min_daily_orders_override is
  'Per-courier override of the plan minimum orders required for the stipend.';

/* ── 3. updated_at triggers ─────────────────────────────────────────────── */

drop trigger if exists courier_profit_plans_touch_updated_at
  on app.courier_profit_plans;
create trigger courier_profit_plans_touch_updated_at
  before update on app.courier_profit_plans
  for each row execute function app.touch_updated_at();

drop trigger if exists courier_plan_zone_rules_touch_updated_at
  on app.courier_plan_zone_rules;
create trigger courier_plan_zone_rules_touch_updated_at
  before update on app.courier_plan_zone_rules
  for each row execute function app.touch_updated_at();

/* ── 4. RLS: zero unprotected features ──────────────────────────────────── */

alter table app.courier_profit_plans enable row level security;
alter table app.courier_plan_zone_rules enable row level security;

drop policy if exists courier_profit_plans_read on app.courier_profit_plans;
create policy courier_profit_plans_read on app.courier_profit_plans
  for select to authenticated
  using (
    app.has_permission('view_courier_plans')
    or app.has_permission('manage_courier_plans')
  );

drop policy if exists courier_profit_plans_write on app.courier_profit_plans;
create policy courier_profit_plans_write on app.courier_profit_plans
  for all to authenticated
  using (app.has_permission('manage_courier_plans'))
  with check (app.has_permission('manage_courier_plans'));

drop policy if exists courier_plan_zone_rules_read on app.courier_plan_zone_rules;
create policy courier_plan_zone_rules_read on app.courier_plan_zone_rules
  for select to authenticated
  using (
    app.has_permission('view_courier_plans')
    or app.has_permission('manage_courier_plans')
  );

drop policy if exists courier_plan_zone_rules_write on app.courier_plan_zone_rules;
create policy courier_plan_zone_rules_write on app.courier_plan_zone_rules
  for all to authenticated
  using (app.has_permission('manage_courier_plans'))
  with check (app.has_permission('manage_courier_plans'));

grant select, insert, update, delete
  on app.courier_profit_plans, app.courier_plan_zone_rules
  to authenticated, service_role;

/* ── 5. Permissions + grants ────────────────────────────────────────────── */

insert into app.permissions (key, label, description, group_key, sort_order) values
  (
    'view_courier_plans',
    'عرض خطط أرباح المناديب',
    'فتح شاشة خطط الأرباح وقواعد الشرائح والأسعار.',
    'المقاصة والعمليات',
    107
  ),
  (
    'manage_courier_plans',
    'إدارة خطط أرباح المناديب',
    'إنشاء خطط الأرباح وتعديلها وحذفها وإسنادها للمناديب.',
    'المقاصة والعمليات',
    108
  )
on conflict (key) do update
  set label = excluded.label,
      description = excluded.description,
      group_key = excluded.group_key,
      sort_order = excluded.sort_order;

/* Executives: the founder tier, every clearance-4 system admin, and
 * Dr.Ahmed Fathi (granted by id, the authoritative key) receive both. */
insert into app.user_permissions (user_id, permission_key)
select u.id, p.key
  from app.users u
  cross join (values ('view_courier_plans'), ('manage_courier_plans')) as p(key)
 where u.active
   and (
     u.clearance_level >= 4
     or u.title in ('مؤسس', 'founder')
     or u.id = '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'
   )
on conflict (user_id, permission_key) do nothing;

/* Operational leads get read-only access so they can read a courier's plan
 * without any edit, delete or reassignment rights. */
insert into app.user_permissions (user_id, permission_key)
select u.id, 'view_courier_plans'
  from app.users u
 where u.active
   and u.title like 'مدير تشغيل%'
on conflict (user_id, permission_key) do nothing;

/* Rebuild the permission set of every account that gained a grant. */
update app.users
   set auth_revision = auth_revision + 1
 where active
   and (
     clearance_level >= 4
     or title in ('مؤسس', 'founder')
     or title like 'مدير تشغيل%'
     or id = '8b837bd0-b3b5-4c0b-9b94-abc8b4f5446b'
   );

/* ── 6. Seed the two production plans ───────────────────────────────────── */

insert into app.courier_profit_plans
  (name, is_active, target_period, target_order_count, daily_stipend,
   min_daily_orders_for_stipend)
values
  ('الأساسيين', true, 'daily', 15, 165.00, 1),
  ('الفريلانس', true, 'daily', 0, 0.00, 1)
on conflict (name) do update
  set is_active = excluded.is_active,
      target_period = excluded.target_period,
      target_order_count = excluded.target_order_count,
      daily_stipend = excluded.daily_stipend,
      min_daily_orders_for_stipend = excluded.min_daily_orders_for_stipend,
      updated_at = now();

/* Rules are fully owned by this seed: rebuild them so a re-run is exact. */
delete from app.courier_plan_zone_rules r
 using app.courier_profit_plans p
 where r.plan_id = p.id
   and p.name in ('الأساسيين', 'الفريلانس');

insert into app.courier_plan_zone_rules (
  plan_id, priority, zone_name, is_active, calc_method,
  counts_toward_target, same_after_target,
  before_base_amount, before_per_km_rate,
  after_base_amount, after_per_km_rate
)
select
  p.id, v.priority, v.zone_name, v.is_active, v.calc_method,
  v.counts_toward_target, v.same_after_target,
  v.before_base_amount, v.before_per_km_rate,
  v.after_base_amount, v.after_per_km_rate
from app.courier_profit_plans p
join (values
  ('الأساسيين', 1, 'دسوق الكبرى', false, 'base_plus_km', true, true,
   0.00, 10.00, 0.00, 10.00),
  ('الأساسيين', 2, 'دسوق - نطاق 2', true, 'base_plus_km', true, true,
   0.00, 10.00, 0.00, 10.00),
  ('الأساسيين', 3, 'باقي المناطق', true, 'flat_per_order', true, false,
   7.00, 0.00, 15.00, 0.00),
  ('الفريلانس', 1, 'دسوق', true, 'flat_per_order', true, true,
   14.00, 0.00, 14.00, 0.00),
  ('الفريلانس', 2, 'دسوق - نطاق 2', true, 'base_plus_km', true, true,
   0.00, 8.00, 0.00, 8.00),
  ('الفريلانس', 3, 'باقي المناطق', true, 'flat_per_order', true, true,
   0.00, 0.00, 0.00, 0.00)
) as v(
  plan_name, priority, zone_name, is_active, calc_method,
  counts_toward_target, same_after_target,
  before_base_amount, before_per_km_rate,
  after_base_amount, after_per_km_rate
)
on v.plan_name = p.name;

/* ── 7. Ensure محمد فهمى exists, then assign all eight partners ─────────── */

insert into app.couriers
  (display_name, phone, fixed_profit_per_order_minor, active, is_internal_staff)
select 'محمد فهمى', '01288280124', 700, true, false
 where not exists (
   select 1 from app.couriers
    where display_name = 'محمد فهمى' or phone = '01288280124'
 );

/* Phone numbers are cleaned and each partner is linked to its plan. Updating
 * by display name keeps the assignment idempotent across re-runs. */
update app.couriers c
   set phone = v.phone,
       profit_plan_id = p.id,
       active = true
  from (values
    ('يوسف علي', '01002943739', 'الأساسيين'),
    ('عبدالرحمن الفخراني', '01034894418', 'الأساسيين'),
    ('محمد ابراهيم العبسي', '01154980436', 'الأساسيين'),
    ('عبدالرحمن السنهوري', '01023740278', 'الأساسيين'),
    ('عبد الرحمن الحلبي', '+201093600008', 'الفريلانس'),
    ('أحمد عطوان', '01013034531', 'الفريلانس'),
    ('فتحي جاويش', '01024062714', 'الفريلانس'),
    ('محمد فهمى', '01288280124', 'الفريلانس')
  ) as v(name, phone, plan_name)
  join app.courier_profit_plans p on p.name = v.plan_name
 where c.display_name = v.name;

/* ZEMBAWY stays internal, unassigned and on its flat 7 EGP internal rate. */
update app.couriers
   set profit_plan_id = null,
       is_internal_staff = true,
       fixed_profit_per_order_minor = 700
 where display_name = 'ZEMBAWY';

commit;
