"use client";

import { useEffect, useState } from "react";

import { Modal } from "@/components/field-ops/modal";
import { Button } from "@/components/ui/button";
import { TextField, ToggleField } from "@/components/ui/form-inputs";
import { SelectMenu } from "@/components/ui/select-menus";
import { PLAN_TARGET_PERIOD_LABEL } from "@/lib/couriers/profit-plans";
import type {
  PlanTargetPeriod,
  ProfitPlanInput,
  ProfitPlanView,
} from "@/lib/couriers/profit-plans-contract";

import { PlanRulesEditor } from "./plan-rules-editor";

type PlanEditorModalProps = {
  open: boolean;
  plan: ProfitPlanView | null;
  busy: boolean;
  onClose: () => void;
  onSave: (input: ProfitPlanInput, planId: string | null) => Promise<boolean>;
};

const PERIOD_OPTIONS: { value: PlanTargetPeriod; label: string }[] = [
  { value: "daily", label: PLAN_TARGET_PERIOD_LABEL.daily },
  { value: "monthly", label: PLAN_TARGET_PERIOD_LABEL.monthly },
];

function blankInput(): ProfitPlanInput {
  return {
    name: "",
    isActive: true,
    targetPeriod: "daily",
    targetOrderCount: 15,
    dailyStipend: 0,
    minDailyOrdersForStipend: 1,
    rules: [],
  };
}

function inputFrom(plan: ProfitPlanView | null): ProfitPlanInput {
  if (!plan) return blankInput();
  return {
    name: plan.name,
    isActive: plan.isActive,
    targetPeriod: plan.targetPeriod,
    targetOrderCount: plan.targetOrderCount,
    dailyStipend: plan.dailyStipend,
    minDailyOrdersForStipend: plan.minDailyOrdersForStipend,
    rules: plan.rules.map((rule) => ({ ...rule })),
  };
}

export function PlanEditorModal({
  open,
  plan,
  busy,
  onClose,
  onSave,
}: PlanEditorModalProps) {
  const [form, setForm] = useState<ProfitPlanInput>(() => inputFrom(plan));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setForm(inputFrom(plan));
    setError("");
  }, [open, plan]);

  function set<K extends keyof ProfitPlanInput>(key: K, value: ProfitPlanInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    setError("");
    if (form.name.trim().length < 2) {
      setError("اسم الخطة مطلوب.");
      return;
    }
    const ok = await onSave(
      { ...form, name: form.name.trim() },
      plan?.id ?? null,
    );
    if (ok) onClose();
  }

  const activeRules = form.rules.filter((rule) => rule.isActive).length;
  const isEdit = plan !== null;

  return (
    <Modal
      open={open}
      eyebrow="خطط الأرباح"
      title={isEdit ? "تعديل خطة الأرباح" : "خطة أرباح جديدة"}
      description="حدّد الهدف والبدل اليومي وقواعد أسعار المناطق قبل الهدف وبعده."
      onClose={onClose}
      wide
    >
      <div className="plan-editor">
        <div className="form-grid">
          <TextField
            label="اسم الخطة"
            required
            value={form.name}
            placeholder="مثل: الأساسيين"
            onChange={(event) => set("name", event.target.value)}
          />
          <SelectMenu
            label="دورة الهدف"
            value={form.targetPeriod}
            options={PERIOD_OPTIONS}
            onChange={(value) => set("targetPeriod", value)}
          />
          <TextField
            label="عدد الطلبات المستهدف"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            dir="ltr"
            hint="0 يعني بلا هدف: تُحتسب كل الطلبات بالسعر الأساسي."
            value={form.targetOrderCount}
            onChange={(event) => set("targetOrderCount", Number(event.target.value) || 0)}
          />
          <TextField
            label="البدل اليومي"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            dir="ltr"
            hint="0 يعني لا يوجد بدل."
            value={form.dailyStipend}
            onChange={(event) => set("dailyStipend", Number(event.target.value) || 0)}
          />
          <TextField
            label="أقل عدد طلبات لاستحقاق البدل"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            dir="ltr"
            value={form.minDailyOrdersForStipend}
            onChange={(event) =>
              set("minDailyOrdersForStipend", Number(event.target.value) || 0)
            }
          />
          <ToggleField
            label="الخطة مفعّلة"
            hint="الخطة الموقوفة لا تُستخدم في حساب مستحقات المناديب."
            checked={form.isActive}
            onChange={(checked) => set("isActive", checked)}
          />
        </div>

        <p className="plan-editor-note">
          {`${activeRules} منطقة مفعّلة — الهدف ${form.targetOrderCount} طلب ${PLAN_TARGET_PERIOD_LABEL[form.targetPeriod]}`}
        </p>

        <PlanRulesEditor
          rules={form.rules}
          onChange={(rules) => set("rules", rules)}
        />

        {error ? <p className="form-error">{error}</p> : null}

        <div className="courier-modal-actions">
          <Button variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? "جارٍ الحفظ…" : isEdit ? "حفظ التعديلات" : "إنشاء الخطة"}
          </Button>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
        </div>
      </div>
    </Modal>
  );
}
