/**
 * Card processing fee passed on to the contractor.
 *
 * Invoice and deposit payments are destination charges on the platform
 * account, so Stripe debits its fee (2.9% + 30c for US cards) from Task
 * Iguana's balance. Collecting the same amount as an application fee makes
 * the contractor bear Stripe's standard rate instead, and Task Iguana keeps
 * nothing on top.
 */
export const CARD_FEE_PERCENT = 0.029
export const CARD_FEE_FIXED_CENTS = 30

export function processingFeeCents(amountCents: number): number {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 0
  const fee = Math.round(amountCents * CARD_FEE_PERCENT) + CARD_FEE_FIXED_CENTS
  // Never take more than the charge itself (e.g. a tiny test payment).
  return Math.min(fee, amountCents)
}
