"use client";

import { useMemo, useRef, useState } from "react";

import { Modal } from "@/components/field-ops/modal";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-inputs";
import { SelectMenu } from "@/components/ui/select-menus";
import {
  DEFAULT_QUICK_PRINT_CATEGORY,
  QUICK_PRINT_LOGO_MAX_BYTES,
  type QuickPrintMode,
} from "@/lib/contracts/quick-print-shared";
import { prepareImage } from "@/lib/catalog/image";

type QuickPrintDialogProps = {
  vendorTypes: string[];
  onClose: () => void;
};

const CUSTOM_CATEGORY = "__custom__";

/**
 * Blank / quick-print contract entry point.
 *
 * The first question splits the hand-fill flow from the temporary logo flow.
 * Everything entered here lives only in this dialog: the PDF route renders in
 * memory, and closing the modal discards the uploaded logo and fields.
 */
export function QuickPrintDialog({
  vendorTypes,
  onClose,
}: QuickPrintDialogProps) {
  const [mode, setMode] = useState<QuickPrintMode | null>(null);
  const [merchantName, setMerchantName] = useState("");
  const [category, setCategory] = useState(DEFAULT_QUICK_PRINT_CATEGORY);
  const [customCategory, setCustomCategory] = useState("");
  const [logoDataUri, setLogoDataUri] = useState("");
  const [logoName, setLogoName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const options = useMemo(() => {
    const values = Array.from(new Set(vendorTypes.filter(Boolean)));
    if (!values.includes(DEFAULT_QUICK_PRINT_CATEGORY)) {
      values.unshift(DEFAULT_QUICK_PRINT_CATEGORY);
    }
    return [
      ...values.map((value) => ({ value, label: value })),
      { value: CUSTOM_CATEGORY, label: "فئة أخرى (اكتبها)" },
    ];
  }, [vendorTypes]);

  const categoryValue =
    category === CUSTOM_CATEGORY ? customCategory.trim() : category;

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      setError("صيغة اللوجو يجب أن تكون PNG أو JPG أو WEBP.");
      return;
    }
    if (file.size > QUICK_PRINT_LOGO_MAX_BYTES) {
      setError("حجم اللوجو أكبر من 2 ميجابايت.");
      return;
    }
    try {
      const prepared = await prepareImage(file);
      setLogoDataUri(prepared.dataUrl);
      setLogoName(file.name);
    } catch {
      setError("تعذر قراءة ملف اللوجو. جرّب صورة أخرى.");
    }
  }

  async function print() {
    if (!mode || busy) return;
    setError("");
    if (mode === "logo" && !merchantName.trim()) {
      setError("اسم التاجر مطلوب.");
      return;
    }
    if (mode === "logo" && !categoryValue) {
      setError("الفئة التجارية مطلوبة.");
      return;
    }
    if (mode === "logo" && !logoDataUri) {
      setError("اختر لوجو التاجر.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/contracts/quick-print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          merchantName: mode === "logo" ? merchantName.trim() : "",
          category: mode === "logo" ? categoryValue : "",
          logoDataUri: mode === "logo" ? logoDataUri : "",
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(payload.error ?? "تعذر إنشاء ملف العقد.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        mode === "logo"
          ? `اتفاقية تعاون تجاري - ${merchantName.trim()}.pdf`
          : "اتفاقية تعاون تجاري - عقد فارغ.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      onClose();
    } catch (printError) {
      setError(
        printError instanceof Error
          ? printError.message
          : "تعذر إنشاء ملف العقد.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      eyebrow="العقود"
      title="طباعة عقد سريع"
      description="اختر شكل العقد المطلوب للطباعة."
      onClose={onClose}
      wide
    >
      <div className="quick-print-flow">
        <div className="contract-preview-grid">
          <Button
            type="button"
            variant="ghost"
            className={`contract-preview-card contract-preview-card--lite${
              mode === "blank" ? " quick-print-card--active" : ""
            }`}
            aria-pressed={mode === "blank"}
            onClick={() => setMode("blank")}
          >
            <span className="contract-preview-card__tag">عقد فارغ</span>
            <span className="contract-preview-card__title">
              بدون لوجو
            </span>
            <span className="contract-preview-card__desc">
              عقد بشروط عامة يُستكمل بالبيانات والتوقيع يدوياً.
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={`contract-preview-card${
              mode === "logo" ? " quick-print-card--active" : ""
            }`}
            aria-pressed={mode === "logo"}
            onClick={() => setMode("logo")}
          >
            <span className="contract-preview-card__tag">بلوجو التاجر</span>
            <span className="contract-preview-card__title">
              تصدير مؤقت للطباعة
            </span>
            <span className="contract-preview-card__desc">
              يظهر اسم التاجر والفئة واللوجو في نسخة تُطبع فقط.
            </span>
          </Button>
        </div>

        {mode === "logo" ? (
          <div className="quick-print-fields">
            <TextField
              label="اسم التاجر"
              value={merchantName}
              onChange={(event) => setMerchantName(event.target.value)}
              maxLength={160}
              required
            />
            <SelectMenu
              label="الفئة التجارية"
              value={category}
              onChange={setCategory}
              options={options}
              required
            />
            {category === CUSTOM_CATEGORY ? (
              <TextField
                label="الفئة المخصصة"
                value={customCategory}
                onChange={(event) => setCustomCategory(event.target.value)}
                maxLength={120}
                required
              />
            ) : null}
            <div className="quick-print-logo-field">
              <span className="quick-print-logo-label">لوجو التاجر</span>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void pickLogo(file);
                }}
              />
              <div className="row-actions">
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => fileInput.current?.click()}
                >
                  {logoDataUri ? "استبدال اللوجو" : "اختيار لوجو"}
                </Button>
                {logoDataUri ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setLogoDataUri("");
                      setLogoName("");
                    }}
                  >
                    إزالة
                  </Button>
                ) : null}
                {logoName ? (
                  <span className="quick-print-logo-name">{logoName}</span>
                ) : null}
              </div>
              {logoDataUri ? (
                <img
                  src={logoDataUri}
                  alt="معاينة لوجو التاجر"
                  className="quick-print-logo-preview"
                />
              ) : null}
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="row-actions justify-end">
          <Button variant="quiet" size="sm" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void print()}
            disabled={!mode || busy}
          >
            {busy ? "جارٍ تجهيز العقد…" : "طباعة العقد"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
