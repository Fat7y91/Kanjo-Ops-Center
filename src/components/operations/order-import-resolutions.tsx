"use client";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-inputs";
import { ComboField } from "@/components/ui/select-menus";
import type { CourierOption } from "@/lib/operations/types";

/**
 * Per-courier resolution cards for the CSV import preview.
 *
 * Every courier name the file carries but the roster cannot match gets an
 * explicit choice: create a brand-new courier with its own daily stipend, or
 * point the name at an existing courier and rename it in place. The second
 * option exists so a dashboard name change never spawns a duplicate account.
 */

export type CourierResolutionDraft = {
  action: "create" | "rename";
  /** Daily / fixed profit for a new courier, as entered. */
  profit: string;
  /** The existing courier the CSV name resolves to when renaming. */
  courierId: string;
};

export function OrderImportResolutions({
  couriers,
  unknownCouriers,
  resolutions,
  disabled,
  onChange,
}: {
  couriers: CourierOption[];
  unknownCouriers: { name: string; rows: number }[];
  resolutions: Record<string, CourierResolutionDraft>;
  disabled: boolean;
  onChange: (name: string, next: CourierResolutionDraft) => void;
}) {
  const options = couriers
    .filter((courier) => courier.active)
    .map((courier) => ({ value: courier.id, label: courier.displayName }));

  return (
    <div className="resolution-stack">
      <p className="field-hint">
        وُجد {unknownCouriers.length} اسم مندوب غير مسجّل في الملف. حدّد لكل اسم:
        إنشاء مندوب جديد، أو تحديث اسم مندوب حالي لتفادي إنشاء حساب مكرر.
      </p>

      {unknownCouriers.map(({ name, rows }) => {
        const draft = resolutions[name];
        const action = draft?.action;

        return (
          <div className="resolution-card" key={name}>
            <header className="resolution-card-head">
              <strong>{name}</strong>
              <span className="resolution-card-count">{rows} صف</span>
            </header>

            <div
              className="resolution-options"
              role="group"
              aria-label={`حلّ اسم المندوب ${name}`}
            >
              <Button
                size="sm"
                variant={action === "create" ? "primary" : "quiet"}
                aria-pressed={action === "create"}
                disabled={disabled}
                onClick={() =>
                  onChange(name, {
                    action: "create",
                    profit: draft?.profit ?? "0",
                    courierId: "",
                  })
                }
              >
                إنشاء مندوب جديد
              </Button>
              <Button
                size="sm"
                variant={action === "rename" ? "primary" : "quiet"}
                aria-pressed={action === "rename"}
                disabled={disabled}
                onClick={() =>
                  onChange(name, {
                    action: "rename",
                    profit: draft?.profit ?? "",
                    courierId: draft?.courierId ?? "",
                  })
                }
              >
                تحديث اسم مندوب حالي
              </Button>
            </div>

            {action === "create" ? (
              <TextField
                label="الربح الثابت / اليومية الثابتة ج.م."
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                dir="ltr"
                value={draft?.profit ?? "0"}
                disabled={disabled}
                onChange={(event) =>
                  onChange(name, {
                    action: "create",
                    profit: event.target.value,
                    courierId: "",
                  })
                }
              />
            ) : null}

            {action === "rename" ? (
              <div className="form-stack">
                <ComboField
                  label="اختر المندوب الحالي لتحديث اسمه"
                  placeholder="اختر المندوب الحالي لتحديث اسمه..."
                  value={draft?.courierId || null}
                  onChange={(courierId) =>
                    onChange(name, {
                      action: "rename",
                      profit: draft?.profit ?? "",
                      courierId: String(courierId),
                    })
                  }
                  options={options}
                  disabled={disabled || options.length === 0}
                />
                {draft?.courierId ? (
                  <p className="resolution-preview" role="note">
                    سيتم تحديث اسم المندوب المختار إلى «{name}» وترحيل كافة
                    طلباته على نفس حسابه المالي دون إنشاء حساب مكرر.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
