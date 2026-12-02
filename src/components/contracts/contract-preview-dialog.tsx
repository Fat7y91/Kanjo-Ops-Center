"use client";

import { Modal } from "@/components/field-ops/modal";
import { Button } from "@/components/ui/button";
import { CONTRACT_TEMPLATE_META, type Contract } from "@/lib/contracts/types";

type ContractPreviewDialogProps = {
  contract: Contract;
  onClose: () => void;
};

/**
 * Version picker shown when an operator clicks "معاينة العقد".
 *
 * Both cards are real links (`target="_blank"`), so the browser opens the PDF
 * without a script-driven `window.open` that pop-up blockers reject. `?mode=`
 * makes the choice explicit and independent of the contract's saved template.
 */
export function ContractPreviewDialog({
  contract,
  onClose,
}: ContractPreviewDialogProps) {
  const full = CONTRACT_TEMPLATE_META.full;
  const lite = CONTRACT_TEMPLATE_META.lite_one_page;

  return (
    <Modal
      open
      eyebrow="سجل العقود"
      title="اختر نسخة العقد للمعاينة والطباعة"
      description={`${contract.merchantName || contract.merchantId} · ${contract.reference}`}
      onClose={onClose}
      wide
      closeOnBackdrop
    >
      <div className="contract-preview-grid">
        <Button
          as="a"
          variant="ghost"
          href={`/api/contracts/${contract.id}/pdf?mode=full`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="contract-preview-card"
        >
          <span className="contract-preview-card__tag">النسخة الرسمية</span>
          <span className="contract-preview-card__title">{full.label}</span>
          <span className="contract-preview-card__desc">{full.description}</span>
          <span className="contract-preview-card__cta">معاينة النسخة الكاملة ←</span>
        </Button>

        <Button
          as="a"
          variant="ghost"
          href={`/api/contracts/${contract.id}/pdf?mode=lite`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="contract-preview-card contract-preview-card--lite"
        >
          <span className="contract-preview-card__tag">الأسهل والأسرع للتاجر</span>
          <span className="contract-preview-card__title">{lite.label}</span>
          <span className="contract-preview-card__desc">{lite.description}</span>
          <span className="contract-preview-card__cta">معاينة النسخة المختصرة ←</span>
        </Button>
      </div>
    </Modal>
  );
}
