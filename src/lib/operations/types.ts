import { z } from "zod";

import type { CouponType } from "@/lib/coupons/types";

/**
 * Operations logger and clearinghouse domain types.
 *
 * Mirrors `20261102000003_operations_clearinghouse.sql`. Money crosses the
 * boundary in major units and is converted once, at the service layer, so a
 * form value can never reach the database in the wrong unit.
 */

export const PAYMENT_METHODS = ["COD", "ONLINE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  COD: "تحصيل عند التسليم",
  ONLINE: "دفع إلكتروني",
};

export const CLEARING_PARTY_TYPES = ["merchant", "courier"] as const;
export type ClearingPartyType = (typeof CLEARING_PARTY_TYPES)[number];

export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export type OperationLog = {
  id: string;
  orderId: string;
  merchantId: string;
  merchantName: string;
  courierId: string;
  courierName: string;
  paymentMethod: PaymentMethod;
  currency: "EGP" | "SAR";
  orderValue: number;
  deliveryFee: number;
  commissionPercent: number;
  commission: number;
  /** Merchant's current contract rate, for the stale-zero warning. */
  merchantCommissionPercent: number;
  courierCutPercent: number;
  courierCut: number;
  /** Coupon code frozen onto the row, or empty when none was applied. */
  couponCode: string;
  /** Coupon discount actually granted at checkout (major units). */
  couponDiscount: number;
  couponShippingDiscount: number;
  couponCashback: number;
  couponPlatformFunded: number;
  couponVendorFunded: number;
  /** Manual wallet discount applied as cash (platform-funded). */
  walletDiscount: number;
  walletDiscountReason: string;
  walletDiscountRef: string;
  note: string;
  occurredAt: string;
  createdAt: string;
};

/** One coupon option offered to the blind-entry form. Type only, never money. */
export type CouponOption = {
  id: string;
  code: string;
  couponType: CouponType;
  active: boolean;
};

/**
 * The row shape the operations table renders.
 *
 * It carries the frozen commission so a row can be audited at a glance, and the
 * merchant's current contract rate so a zero can be flagged amber. Balances and
 * the coupon funding split stay off this shape.
 */
export type OperationSummary = {
  id: string;
  orderId: string;
  merchantName: string;
  courierName: string;
  paymentMethod: PaymentMethod;
  currency: "EGP" | "SAR";
  orderValue: number;
  deliveryFee: number;
  /** Commission frozen onto this order when it was posted. */
  commissionPercent: number;
  commission: number;
  /** Merchant's active contract rate, used for the missing-commission flag. */
  merchantCommissionPercent: number;
  couponCode: string;
  walletDiscount: number;
  note: string;
  occurredAt: string;
};

export function toOperationSummary(operation: OperationLog): OperationSummary {
  return {
    id: operation.id,
    orderId: operation.orderId,
    merchantName: operation.merchantName,
    courierName: operation.courierName,
    paymentMethod: operation.paymentMethod,
    currency: operation.currency,
    orderValue: operation.orderValue,
    deliveryFee: operation.deliveryFee,
    commissionPercent: operation.commissionPercent,
    commission: operation.commission,
    merchantCommissionPercent: operation.merchantCommissionPercent,
    couponCode: operation.couponCode,
    walletDiscount: operation.walletDiscount,
    note: operation.note,
    occurredAt: operation.occurredAt,
  };
}

/**
 * One party ledger account in the clearinghouse.
 *
 * `balance` is the derived journal balance in major units. Positive means the
 * party owes Kanjo (a receivable); negative means Kanjo owes the party (a
 * payable). Settlement posts a balanced entry that zeroes it.
 */
export type ClearingAccountRow = {
  accountId: string;
  partyType: ClearingPartyType;
  partyId: string;
  partyName: string;
  currency: "EGP" | "SAR";
  balance: number;
  /** Latest journal date for the account, ISO `YYYY-MM-DD`. */
  lastActivityAt?: string | null;
  /** Latest settlement/payout date, ISO `YYYY-MM-DD`. */
  lastSettlementAt?: string | null;
  /** Attendance days, couriers only, ISO `YYYY-MM-DD`. */
  workingDates?: string[];
  /** Internal delivery partner (e.g. ZEMBAWY); payable can be excluded. */
  isInternalStaff?: boolean;
};

/** One posted line in a party's statement of account. */
export type PartyStatementLine = {
  id: string;
  entryId: string;
  date: string;
  /** True Cairo business day (`YYYY-MM-DD`) used for day-by-day grouping. */
  businessDay?: string;
  reference: string;
  memo: string;
  debit: number;
  credit: number;
  /** Running balance after this line, in major units (debit − credit). */
  running: number;
  /** Order number from the source operation, when the line is an order. */
  orderNumber?: string;
  /** Exact operation timestamp, when the line is an order. */
  occurredAt?: string;
  /** Order subtotal in major units, when the line is an order. */
  orderValue?: number;
  /** Commission percentage charged on the order. */
  commissionPercent?: number;
  /**
   * Assigned courier who delivered the order. Only populated on merchant
   * statements, where the courier is a different party from the account owner.
   */
  courierName?: string | null;
};

/**
 * A party's full statement of account.
 *
 * Lines are the party's own journal lines, oldest first, with a running
 * balance, so the closing figure equals the clearinghouse balance. `reference`
 * names the source (order id, settlement label) so a line is readable on its
 * own, which is what makes the statement printable.
 */
export type StatementRange = {
  from: string | null;
  to: string | null;
};

export type PartyStatement = {
  accountId: string;
  partyType: ClearingPartyType;
  partyId: string;
  partyName: string;
  currency: "EGP" | "SAR";
  balance: number;
  /** Paid attendance days in the selected range, couriers only. */
  workingDays?: number;
  /** Distinct delivered orders included in the selected range. */
  orderCount: number;
  /** Opening balance before the first displayed line. */
  openingBalance: number;
  /** Selected window; an all-time statement carries null bounds. */
  period: StatementRange;
  lines: PartyStatementLine[];
};

export type CourierOption = {
  id: string;
  displayName: string;
  active: boolean;
};

export type MerchantOption = {
  id: string;
  name: string;
};

const optionalNote = z
  .string()
  .trim()
  .max(500)
  .transform((value) => value ?? "");

export const operationLogInputSchema = z.object({
  orderId: z.string().trim().min(1, "رقم الطلب مطلوب.").max(80),
  merchantId: z.string().trim().min(1, "اختر التاجر."),
  courierId: z.string().uuid("اختر المندوب."),
  paymentMethod: z.enum(PAYMENT_METHODS),
  currency: z.enum(["EGP", "SAR"]).default("EGP"),
  orderValue: z.coerce.number().positive("قيمة الطلب يجب أن تكون أكبر من صفر."),
  deliveryFee: z.coerce.number().min(0, "رسوم التوصيل لا تكون سالبة.").default(0),
  couponId: z
    .string()
    .uuid("اختر كوبوناً صحيحاً.")
    .nullish()
    .transform((value) => value ?? null),
  walletDiscount: z.coerce
    .number()
    .min(0, "خصم المحفظة لا يكون سالباً.")
    .default(0),
  walletDiscountReason: z
    .string()
    .trim()
    .max(200)
    .default(""),
  walletDiscountRef: z
    .string()
    .trim()
    .max(120)
    .default(""),
  note: optionalNote.default(""),
});

export type OperationLogInput = z.infer<typeof operationLogInputSchema>;

export const settleInputSchema = z
  .object({
    receiptNo: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((value) => (value ? value : null)),
    storagePath: z
      .string()
      .trim()
      .max(2048)
      .optional()
      .transform((value) => (value ? value : null)),
    mimeType: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((value) => (value ? value : null)),
    sizeBytes: z.coerce.number().int().min(0).optional().nullable(),
    /**
     * Part of the outstanding balance to settle, in major units. Absent means a
     * full settlement; present must be a positive amount the screen has already
     * checked against the balance. The SQL function re-bounds it regardless.
     */
    amount: z.number().positive().optional(),
  })
  .refine(
    (value) => (value.receiptNo ? Boolean(value.storagePath) : true),
    {
      message: "أرفق ملف الإيصال عند إدخال رقم الإيصال.",
      path: ["storagePath"],
    },
  );

/**
 * Per-order commission override.
 *
 * `commissionRate` is a percentage and accepts decimals, including `0` for an
 * intentional zero-commission (VIP) order. The database recomputes the amount
 * as `order_value × rate / 100`, so the client never sends a money figure.
 */
export const orderCommissionInputSchema = z.object({
  commissionRate: z.coerce
    .number()
    .min(0, "نسبة العمولة لا تكون سالبة.")
    .max(100, "نسبة العمولة لا تتجاوز 100%."),
});

export type OrderCommissionInput = z.infer<typeof orderCommissionInputSchema>;

export const manualAdjustmentInputSchema = z.object({
  direction: z.enum(["credit", "debit"], {
    errorMap: () => ({ message: "نوع الحركة غير صالح." }),
  }),
  amount: z.coerce
    .number({ invalid_type_error: "أدخل مبلغاً رقمياً صالحاً." })
    .positive("المبلغ يجب أن يكون أكبر من صفر.")
    .max(10_000_000, "المبلغ أكبر من الحد المسموح."),
  entryDate: z
    .string({ required_error: "تاريخ الحركة مطلوب." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الحركة غير صالح."),
  reason: z
    .string({ required_error: "اكتب تفسيراً واضحاً للمكافأة أو التسوية." })
    .trim()
    .min(3, "اكتب تفسيراً واضحاً للمكافأة أو التسوية.")
    .max(1000, "التفسير أطول من الحد المسموح."),
});

export type ManualAdjustmentInput = z.infer<
  typeof manualAdjustmentInputSchema
>;
