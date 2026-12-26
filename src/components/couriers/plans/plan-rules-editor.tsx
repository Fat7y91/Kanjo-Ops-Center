"use client";

import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/form-inputs";
import { SelectMenu } from "@/components/ui/select-menus";
import { PLAN_CALC_METHOD_LABEL } from "@/lib/couriers/profit-plans";
import type {
  PlanCalcMethod,
  ProfitPlanRuleInput,
} from "@/lib/couriers/profit-plans-contract";

export function emptyProfitRule(priority: number): ProfitPlanRuleInput {
  return {
    priority,
    zoneName: "",
    isActive: true,
    calcMethod: "flat_per_order",
    countsTowardTarget: true,
    sameAfterTarget: false,
    beforeBaseAmount: 0,
    beforePerKmRate: 0,
    afterBaseAmount: 0,
    afterPerKmRate: 0,
  };
}

const METHOD_OPTIONS: { value: PlanCalcMethod; label: string }[] = [
  { value: "flat_per_order", label: PLAN_CALC_METHOD_LABEL.flat_per_order },
  { value: "base_plus_km", label: PLAN_CALC_METHOD_LABEL.base_plus_km },
];

type PlanRulesEditorProps = {
  rules: ProfitPlanRuleInput[];
  onChange: (rules: ProfitPlanRuleInput[]) => void;
};

function withPriority(rules: ProfitPlanRuleInput[]): ProfitPlanRuleInput[] {
  return rules.map((rule, index) => ({ ...rule, priority: index }));
}

export function PlanRulesEditor({ rules, onChange }: PlanRulesEditorProps) {
  function patch(index: number, next: Partial<ProfitPlanRuleInput>) {
    onChange(
      rules.map((rule, position) => {
        if (position !== index) return rule;
        const merged = { ...rule, ...next };
        if (merged.sameAfterTarget) {
          merged.afterBaseAmount = merged.beforeBaseAmount;
          merged.afterPerKmRate = merged.beforePerKmRate;
        }
        return merged;
      }),
    );
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= rules.length) return;
    const next = [...rules];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(withPriority(next));
  }

  function remove(index: number) {
    onChange(withPriority(rules.filter((_, position) => position !== index)));
  }

  return (
    <div className="plan-rules">
      <div className="plan-rules-head">
        <div>
          <h3>قواعد المناطق</h3>
          <p>يُطبَّق أول تطابق لاسم المنطقة، وإلا يُحتسب رسم الطلب من ملف الاستيراد.</p>
        </div>
        <Button
          variant="quiet"
          size="sm"
          onClick={() => onChange([...rules, emptyProfitRule(rules.length)])}
        >
          إضافة منطقة
        </Button>
      </div>

      {rules.length === 0 ? (
        <p className="plan-rules-empty">
          لا توجد قواعد بعد. أضف منطقة لتحديد سعر الطلب.
        </p>
      ) : null}

      {rules.map((rule, index) => {
        const byDistance = rule.calcMethod === "base_plus_km";
        return (
          <fieldset key={index} className="plan-rule">
            <legend className="sr-only">{`قاعدة ${index + 1}`}</legend>

            <div className="plan-rule-top">
              <TextField
                label="المنطقة"
                value={rule.zoneName}
                placeholder="مثل: دسوق"
                onChange={(event) => patch(index, { zoneName: event.target.value })}
              />
              <SelectMenu
                label="طريقة الحساب"
                value={rule.calcMethod}
                options={METHOD_OPTIONS}
                onChange={(value) => patch(index, { calcMethod: value })}
              />
              <div className="plan-rule-order">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label="تحريك لأعلى"
                >
                  أعلى
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(index, 1)}
                  disabled={index === rules.length - 1}
                  aria-label="تحريك لأسفل"
                >
                  أسفل
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => remove(index)}
                  aria-label={`حذف منطقة ${rule.zoneName || index + 1}`}
                >
                  حذف
                </Button>
              </div>
            </div>

            <div className="plan-rule-amounts">
              <TextField
                label="ثابت قبل الهدف"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                dir="ltr"
                value={rule.beforeBaseAmount}
                onChange={(event) =>
                  patch(index, { beforeBaseAmount: Number(event.target.value) || 0 })
                }
              />
              {byDistance ? (
                <TextField
                  label="لكل كم قبل الهدف"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  dir="ltr"
                  value={rule.beforePerKmRate}
                  onChange={(event) =>
                    patch(index, { beforePerKmRate: Number(event.target.value) || 0 })
                  }
                />
              ) : null}
              <TextField
                label="ثابت بعد الهدف"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                dir="ltr"
                disabled={rule.sameAfterTarget}
                value={rule.afterBaseAmount}
                onChange={(event) =>
                  patch(index, { afterBaseAmount: Number(event.target.value) || 0 })
                }
              />
              {byDistance ? (
                <TextField
                  label="لكل كم بعد الهدف"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  dir="ltr"
                  disabled={rule.sameAfterTarget}
                  value={rule.afterPerKmRate}
                  onChange={(event) =>
                    patch(index, { afterPerKmRate: Number(event.target.value) || 0 })
                  }
                />
              ) : null}
            </div>

            <div className="plan-rule-flags">
              <CheckboxField
                label="مفعّلة"
                checked={rule.isActive}
                onChange={(checked) => patch(index, { isActive: checked })}
              />
              <CheckboxField
                label="تُحتسب في الهدف"
                checked={rule.countsTowardTarget}
                onChange={(checked) => patch(index, { countsTowardTarget: checked })}
              />
              <CheckboxField
                label="نفس السعر بعد الهدف"
                checked={rule.sameAfterTarget}
                onChange={(checked) => patch(index, { sameAfterTarget: checked })}
              />
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
