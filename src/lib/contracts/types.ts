import { z } from "zod";

/**
 * Contract register domain types.
 *
 * A contract moves draft → pending_signature → signed, or is cancelled from
 * either open state. `signed` and `cancelled` are terminal: an executed deal is
 * never reworded, and SQL enforces the same rule.
 */
export const CONTRACT_STATUSES = [
  "draft",
  "pending_signature",
  "signed",
  "cancelled",
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_TEMPLATE_MODES = ["full", "lite_one_page"] as const;
export type ContractTemplateMode = (typeof CONTRACT_TEMPLATE_MODES)[number];

export const CONTRACT_TEMPLATE_META: Record<
  ContractTemplateMode,
  { label: string; description: string }
> = {
  full: {
    label: "النسخة الكاملة (20 بند مفصل)",
    description:
      "تشمل صفحة الغلاف، بيانات السجل والضرائب، كافة البنود القانونية الـ 20، وملحق العمولات والتوقيعات.",
  },
  lite_one_page: {
    label: "النسخة المختصرة التطمينية (ورقة واحدة فقط)",
    description:
      "صفحة A4 واحدة خفيفة ومطمئنة للتاجر تثبّت نسبة العمولة وحقوق الطرفين بدون بنود جزائية.",
  },
};

export const CONTRACT_STATUS_META: Record<
  ContractStatus,
  { label: string; tone: string }
> = {
  draft: { label: "مسودة", tone: "" },
  pending_signature: { label: "يتطلب توقيعاً", tone: "badge-gold" },
  signed: { label: "موقّع", tone: "badge-green" },
  cancelled: { label: "ملغى", tone: "badge-red" },
};

export const contractSchema = z.object({
  id: z.string(),
  reference: z.string().min(1),
  serialNumber: z.number().int().nonnegative().nullable(),
  merchantId: z.string().min(1),
  merchantName: z.string(),
  cityId: z.string().nullable(),
  value: z.number().nonnegative(),
  currency: z.enum(["EGP", "SAR"]),
  status: z.enum(CONTRACT_STATUSES),
  /** Document template chosen for this contract. */
  templateMode: z.enum(CONTRACT_TEMPLATE_MODES).default("full"),
  /** Headline commission rate in force, or null when no rate is known yet. */
  commissionRate: z.number().nonnegative().nullable().default(null),
  signatory: z.string(),
  body: z.string(),
  storagePath: z.string().nullable(),
  sha256: z.string().nullable(),
  signedAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Contract = z.infer<typeof contractSchema>;

export const CONTRACT_DRAFT_INPUT = z.object({
  merchantId: z.string().trim().min(1, "اختر تاجراً."),
  merchantName: z.string().trim().default(""),
  cityId: z.string().nullable().default(null),
  value: z.number().nonnegative().default(0),
  currency: z.enum(["EGP", "SAR"]).default("EGP"),
  /**
   * Headline commission percentage the draft opens with. Pre-filled from the
   * merchant's agreed rate so the paperwork never starts at zero, and stored as
   * the contract's `commission_base` override when present.
   */
  commissionRate: z
    .number()
    .nonnegative()
    .max(100, "النسبة يجب ألا تتجاوز 100.")
    .nullable()
    .optional(),
  /** Contract document template; defaults to the full legal paper. */
  templateMode: z.enum(CONTRACT_TEMPLATE_MODES).default("full"),
  // Clause text is unbounded here: the rendered contract can be long and the
  // database column is `text`. Length is a document concern, not an input rule.
  body: z.string().trim().default(""),
});
export type ContractDraftInput = z.infer<typeof CONTRACT_DRAFT_INPUT>;

export const CONTRACT_EDIT_INPUT = CONTRACT_DRAFT_INPUT.partial().extend({
  body: z.string().trim().optional(),
});
export type ContractEditInput = z.infer<typeof CONTRACT_EDIT_INPUT>;

/* ── Clauses and commission lines ────────────────────────────────────────── */

export const CONTRACT_CLAUSE_SCOPES = ["contract", "vendor_type", "merchant"] as const;
export type ContractClauseScope = (typeof CONTRACT_CLAUSE_SCOPES)[number];

export const contractClauseSchema = z.object({
  id: z.string(),
  contractId: z.string().nullable(),
  scope: z.enum(CONTRACT_CLAUSE_SCOPES),
  vendorTypeId: z.string().nullable(),
  merchantId: z.string().nullable(),
  ordinal: z.number().int().nonnegative(),
  titleAr: z.string(),
  bodyAr: z.string(),
  active: z.boolean(),
});
export type ContractClause = z.infer<typeof contractClauseSchema>;

export const CONTRACT_CLAUSE_INPUT = z.object({
  scope: z.enum(CONTRACT_CLAUSE_SCOPES).default("contract"),
  vendorTypeId: z.string().trim().nullable().default(null),
  merchantId: z.string().trim().nullable().default(null),
  ordinal: z.number().int().nonnegative().default(0),
  titleAr: z.string().trim().default(""),
  bodyAr: z.string().default(""),
  active: z.boolean().default(true),
});
export type ContractClauseInput = z.infer<typeof CONTRACT_CLAUSE_INPUT>;

export const contractCommissionLineSchema = z.object({
  id: z.string(),
  contractId: z.string(),
  categoryName: z.string(),
  commissionRate: z.number().nonnegative(),
});
export type ContractCommissionLine = z.infer<typeof contractCommissionLineSchema>;

export const CONTRACT_COMMISSION_LINE_INPUT = z.object({
  categoryName: z.string().trim().min(1, "اسم التصنيف مطلوب."),
  commissionRate: z.number().nonnegative().max(100, "النسبة يجب ألا تتجاوز 100."),
});
export type ContractCommissionLineInput = z.infer<
  typeof CONTRACT_COMMISSION_LINE_INPUT
>;

export const CONTRACT_ACTION_INPUT = z.object({
  action: z.enum(["send", "sign", "cancel", "reopen"]),
  note: z.string().trim().max(500).optional(),
});
export type ContractActionInput = z.infer<typeof CONTRACT_ACTION_INPUT>;

/**
 * Governance actions on an executed contract. `amend` carries the new headline
 * rate; the state-changing actions (`reopen`, `terminate`, `delete`) may carry a
 * short note that lands in the audit trail.
 */
export const CONTRACT_GOVERNANCE_INPUT = z
  .object({
    action: z.enum(["amend", "reopen", "terminate", "delete"]),
    commissionRate: z
      .number()
      .nonnegative()
      .max(100, "النسبة يجب ألا تتجاوز 100.")
      .optional(),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action === "amend" && value.commissionRate == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["commissionRate"],
        message: "أدخل نسبة العمولة الجديدة.",
      });
    }
  });
export type ContractGovernanceInput = z.infer<typeof CONTRACT_GOVERNANCE_INPUT>;
