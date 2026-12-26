"use client";

import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { courierMoney } from "@/lib/couriers/format";
import { PLAN_TARGET_PERIOD_LABEL } from "@/lib/couriers/profit-plans";
import type {
  CourierProfitPlanConfig,
  CourierPlanZoneRule,
  ProfitPlanView,
} from "@/lib/couriers/profit-plans-contract";

type PlanCardProps = {
  plan: ProfitPlanView;
  canManage: boolean;
  onEdit: (plan: ProfitPlanView) => void;
  onDelete: (plan: ProfitPlanView) => void;
};

export function planTargetLabel(plan: CourierProfitPlanConfig): string {
  if (plan.targetOrderCount <= 0) return "بلا هدف";
  return `${plan.targetOrderCount} طلب ${PLAN_TARGET_PERIOD_LABEL[plan.targetPeriod]}`;
}

function rulePrice(rule: CourierPlanZoneRule): string {
  if (rule.calcMethod === "base_plus_km") {
    return `${courierMoney(rule.beforeBaseAmount, "EGP")} + ${courierMoney(
      rule.beforePerKmRate,
      "EGP",
    )}/كم`;
  }
  if (rule.sameAfterTarget || rule.afterBaseAmount === rule.beforeBaseAmount) {
    return courierMoney(rule.beforeBaseAmount, "EGP");
  }
  return `${courierMoney(rule.beforeBaseAmount, "EGP")} ← ${courierMoney(
    rule.afterBaseAmount,
    "EGP",
  )}`;
}

export function PlanCard({ plan, canManage, onEdit, onDelete }: PlanCardProps) {
  const activeRules = plan.rules.filter((rule) => rule.isActive);

  return (
    <article className="plan-card" data-inactive={!plan.isActive || undefined}>
      <header className="plan-card-head">
        <div>
          <h2>{plan.name}</h2>
          <p className="plan-card-target">{planTargetLabel(plan)}</p>
        </div>
        {canManage ? (
          <DropdownMenu
            label="خيارات"
            items={[
              { id: "edit", label: "تعديل الخطة", onSelect: () => onEdit(plan) },
              {
                id: "delete",
                label: "حذف الخطة",
                tone: "danger",
                onSelect: () => onDelete(plan),
              },
            ]}
          />
        ) : null}
      </header>

      <div className="plan-card-badges">
        <span className="plan-badge">{plan.isActive ? "مفعّلة" : "موقوفة"}</span>
        <span className="plan-badge plan-badge-gold">
          {plan.dailyStipend > 0
            ? `بدل ${courierMoney(plan.dailyStipend, "EGP")} يوميًا`
            : "بلا بدل"}
        </span>
        <span className="plan-badge">
          {`${plan.couriers.length} مندوب`}
        </span>
      </div>

      <div className="plan-card-rules">
        {activeRules.length === 0 ? (
          <p className="plan-card-empty">لا توجد قواعد مناطق — تُحتسب رسوم الطلبات من ملف الاستيراد.</p>
        ) : (
          activeRules.map((rule) => (
            <div key={rule.id} className="plan-rule-chip">
              <span className="plan-rule-chip-zone">{rule.zoneName}</span>
              <span className="plan-rule-chip-price" dir="ltr">
                {rulePrice(rule)}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="plan-card-couriers">
        {plan.couriers.length === 0 ? (
          <span className="plan-card-muted">لم يُربط أي مندوب بهذه الخطة.</span>
        ) : (
          plan.couriers.map((courier) => (
            <span key={courier.id} className="plan-partner">
              {courier.displayName}
            </span>
          ))
        )}
      </div>
    </article>
  );
}
