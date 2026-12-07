begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Contract template mode.
 *
 * A merchant contract can be issued as the full 20-clause legal document or as
 * a single-page reassuring executive summary that still locks in Kanjo's
 * commission. The mode is stored on the contract so the operator's choice
 * survives a reload; a PDF request may still override it with `?mode=full` or
 * `?mode=lite` for an on-demand preview.
 *
 * Re-runnable: guarded `add column if not exists` plus a named constraint that
 * is dropped before it is recreated.
 * ───────────────────────────────────────────────────────────────────────── */

alter table app.contracts
  add column if not exists template_mode text not null default 'full';

alter table app.contracts
  drop constraint if exists contracts_template_mode_allowed;

alter table app.contracts
  add constraint contracts_template_mode_allowed
  check (template_mode in ('full', 'lite_one_page'));

comment on column app.contracts.template_mode is
  'Contract document template: full 20-clause legal paper or a single-page reassurance summary.';

commit;
