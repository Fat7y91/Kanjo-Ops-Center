"use client";

import { useEffect } from "react";

import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import type {
  CourierPlanLink,
  ProfitPlanView,
} from "@/lib/couriers/profit-plans-contract";

import { CourierAssignments } from "./courier-assignments";
import { PlanCard } from "./plan-card";
import { PlanEditorModal } from "./plan-editor-modal";
import { useProfitPlans } from "./use-profit-plans";

type ProfitPlansIslandProps = {
  initialPlans: ProfitPlanView[];
  initialCouriers: CourierPlanLink[];
  canManage: boolean;
};

export function ProfitPlansIsland({
  initialPlans,
  initialCouriers,
  canManage,
}: ProfitPlansIslandProps) {
  const state = useProfitPlans({ initialPlans, initialCouriers, canManage });
  const { toast, setToast } = state;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4500);
    return () => window.clearTimeout(timer);
  }, [toast, setToast]);

  const activePlans = state.plans.filter((plan) => plan.isActive).length;
  const assigned = state.couriers.filter((courier) => courier.profitPlanId).length;

  return (
    <>
      <PageHeader
        eyebrow="خطط الأرباح"
        title="خطط أرباح المناديب"
        description="حدّد أسعار المناطق قبل الهدف وبعده، والبدل اليومي، وربط كل مندوب بخطته."
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => state.setCreating(true)}>
              خطة جديدة
            </Button>
          ) : null
        }
      />

      {state.error ? <p className="form-error">{state.error}</p> : null}

      <div className="plan-stats">
        <StatCard
          label="خطط الأرباح"
          value={String(state.plans.length)}
          detail={`${activePlans} مفعّلة`}
        />
        <StatCard
          label="مناديب مربوطون"
          value={`${assigned} / ${state.couriers.length}`}
          detail="شركاء لهم خطة سعرية"
          tone="gold"
        />
        <StatCard
          label="بلا خطة"
          value={String(state.couriers.length - assigned)}
          detail="تُقرأ رسومهم من ملف الاستيراد"
          tone={state.couriers.length - assigned > 0 ? "red" : "green"}
        />
      </div>

      <div className="plan-grid">
        {state.plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            canManage={canManage}
            onEdit={state.setEditing}
            onDelete={(target) => {
              if (
                window.confirm(
                  `حذف خطة ${target.name}؟ سيُلغى ربط ${target.couriers.length} مندوب بها.`,
                )
              ) {
                void state.remove(target);
              }
            }}
          />
        ))}
      </div>

      {state.plans.length === 0 ? (
        <p className="plan-empty">
          لا توجد خطط أرباح بعد. أنشئ أول خطة لتحديد أسعار المناطق.
        </p>
      ) : null}

      <CourierAssignments
        plans={state.plans}
        couriers={state.couriers}
        canManage={canManage}
        assigningId={state.assigningId}
        onAssign={(courierId, planId) => void state.assign(courierId, planId)}
      />

      <PlanEditorModal
        open={state.creating || state.editing !== null}
        plan={state.editing}
        busy={state.busy}
        onClose={() => {
          state.setCreating(false);
          state.setEditing(null);
        }}
        onSave={state.save}
      />

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </>
  );
}
