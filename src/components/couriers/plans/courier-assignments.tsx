"use client";

import { SelectMenu } from "@/components/ui/select-menus";
import type {
  CourierPlanLink,
  ProfitPlanView,
} from "@/lib/couriers/profit-plans-contract";

type CourierAssignmentsProps = {
  plans: ProfitPlanView[];
  couriers: CourierPlanLink[];
  canManage: boolean;
  assigningId: string | null;
  onAssign: (courierId: string, planId: string | null) => void;
};

export function CourierAssignments({
  plans,
  couriers,
  canManage,
  assigningId,
  onAssign,
}: CourierAssignmentsProps) {
  const options = [
    { value: "", label: "بدون خطة" },
    ...plans.map((plan) => ({
      value: plan.id,
      label: plan.name,
      hint: plan.isActive ? undefined : "موقوفة",
      disabled: !plan.isActive,
    })),
  ];

  const unassigned = couriers.filter((courier) => !courier.profitPlanId).length;

  return (
    <section className="plan-assignments">
      <header className="plan-assignments-head">
        <div>
          <h2>ربط المناديب بالخطط</h2>
          <p>
            {unassigned > 0
              ? `${unassigned} مندوب بلا خطة — رسوم طلباتهم تُقرأ من ملف الاستيراد.`
              : "كل المناديب مربوطون بخطة."}
          </p>
        </div>
      </header>

      <div className="plan-assignment-list">
        {couriers.map((courier) => (
          <div key={courier.id} className="plan-assignment-row">
            <span className="plan-assignment-name">
              {courier.displayName}
              {!courier.active ? (
                <span className="plan-card-muted"> (موقوف)</span>
              ) : null}
            </span>
            {canManage ? (
              <SelectMenu
                ariaLabel={`خطة ${courier.displayName}`}
                value={courier.profitPlanId ?? ""}
                options={options}
                disabled={assigningId === courier.id}
                onChange={(value) => onAssign(courier.id, value === "" ? null : value)}
                className="plan-assignment-select"
              />
            ) : (
              <span className="plan-assignment-value">
                {plans.find((plan) => plan.id === courier.profitPlanId)?.name ??
                  "بدون خطة"}
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
