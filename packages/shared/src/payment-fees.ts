/**
 * Payment provider fees (Stripe for cards, BitriPay and KODA for mobile money) are paid by the payer, on top of the
 * amount and of the 2% processing fee, so 3JN Fund never loses money on a payment. The rates are set by staff in
 * Platform settings to match each provider's contract.
 */
export type FeeMethod = 'card' | 'bitripay' | 'koda';
/** pct: percentage of the amount charged (2.9 = 2.9%); fixed: USD per payment. */
export type ProviderFeeRate = { pct: number; fixed: number };
export type ProviderFees = Record<FeeMethod, ProviderFeeRate>;

/**
 * The platform's rates, chosen to cover the worst common case so a payment never costs 3JN Fund money: Stripe's
 * standard card rate plus its international-card surcharge (2.9% + 1.5%, plus $0.30), and 3.5% for mobile money
 * (BitriPay, and the mobile-money operator behind KODA). Staff can change them in Platform settings.
 */
export const DEFAULT_PROVIDER_FEES: ProviderFees = {
  card: { pct: 4.4, fixed: 0.3 },
  bitripay: { pct: 3.5, fixed: 0 },
  koda: { pct: 3.5, fixed: 0 },
};

export const PROVIDER_FEE_LABEL: Record<FeeMethod, string> = {
  card: 'Card processing fee (Stripe)',
  bitripay: 'Mobile money fee (BitriPay)',
  koda: 'Mobile money operator fee (KODA)',
};

/**
 * The provider fee to add so that, after the provider takes its cut of the whole payment, the platform still
 * receives `base` in full. Rounded up to the cent.
 */
export function providerFeeFor(base: number, rate: ProviderFeeRate | undefined): number {
  if (!rate || !(base > 0)) return 0;
  const p = Math.min(Math.max(rate.pct || 0, 0), 50) / 100;
  const fixed = Math.max(rate.fixed || 0, 0);
  if (!p && !fixed) return 0;
  const total = (base + fixed) / (1 - p);
  return Math.ceil(Math.round((total - base) * 1e6) / 1e4) / 100;
}

/** Text such as "4.4% + $0.30". */
export function describeRate(rate: ProviderFeeRate) {
  const pct = `${Number(rate.pct.toFixed(2))}%`;
  return rate.fixed > 0 ? `${pct} + $${rate.fixed.toFixed(2)}` : pct;
}
