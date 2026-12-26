"use client";

import { useCallback, useState } from "react";

import type {
  CourierPlanLink,
  ProfitPlanInput,
  ProfitPlanView,
  ProfitPlansPayload,
} from "@/lib/couriers/profit-plans-contract";

type UseProfitPlansOptions = {
  initialPlans: ProfitPlanView[];
  initialCouriers: CourierPlanLink[];
  canManage: boolean;
};

const PLAN_ENDPOINT = "/api/couriers/plans";

export function useProfitPlans({
  initialPlans,
  initialCouriers,
  canManage,
}: UseProfitPlansOptions) {
  const [plans, setPlans] = useState<ProfitPlanView[]>(initialPlans);
  const [couriers, setCouriers] = useState<CourierPlanLink[]>(initialCouriers);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ProfitPlanView | null>(null);
  const [busy, setBusy] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const apply = useCallback((payload: ProfitPlansPayload) => {
    setPlans(payload.plans);
    setCouriers(payload.couriers);
  }, []);

  const refresh = useCallback(async () => {
    const response = await fetch(PLAN_ENDPOINT, { cache: "no-store" });
    const body = (await response.json().catch(() => ({}))) as
      | (ProfitPlansPayload & { error?: string })
      | { error?: string };
    if (!response.ok || !("plans" in body)) return;
    apply(body);
  }, [apply]);

  const save = useCallback(
    async (input: ProfitPlanInput, planId: string | null) => {
      setError("");
      setBusy(true);
      try {
        const response = await fetch(
          planId ? `${PLAN_ENDPOINT}/${planId}` : PLAN_ENDPOINT,
          {
            method: planId ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          },
        );
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!response.ok) {
          setError(body.error ?? "تعذر حفظ الخطة.");
          return false;
        }
        await refresh();
        setToast(planId ? "تم تحديث خطة الأرباح." : "تم إنشاء خطة الأرباح.");
        return true;
      } catch {
        setError("تعذر الاتصال بالخادم.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const remove = useCallback(
    async (plan: ProfitPlanView) => {
      setError("");
      setBusy(true);
      try {
        const response = await fetch(`${PLAN_ENDPOINT}/${plan.id}`, {
          method: "DELETE",
        });
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!response.ok) {
          setError(body.error ?? "تعذر حذف الخطة.");
          return;
        }
        await refresh();
        setToast("تم حذف الخطة.");
      } catch {
        setError("تعذر الاتصال بالخادم.");
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const assign = useCallback(
    async (courierId: string, planId: string | null) => {
      if (!canManage) return;
      setError("");
      setAssigningId(courierId);
      try {
        const response = await fetch(`${PLAN_ENDPOINT}/assign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courierId, planId }),
        });
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!response.ok) {
          setError(body.error ?? "تعذر ربط المندوب بالخطة.");
          return;
        }
        await refresh();
        setToast(planId ? "تم ربط المندوب بالخطة." : "تم إلغاء ربط المندوب.");
      } catch {
        setError("تعذر الاتصال بالخادم.");
      } finally {
        setAssigningId(null);
      }
    },
    [canManage, refresh],
  );

  return {
    plans,
    couriers,
    creating,
    editing,
    busy,
    assigningId,
    error,
    toast,
    canManage,
    setCreating,
    setEditing,
    setToast,
    save,
    remove,
    assign,
  };
}
