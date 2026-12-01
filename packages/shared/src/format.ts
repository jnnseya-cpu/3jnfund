/** Formatting helpers shared by server and client components. */
import { BASE_CURRENCY, currencySymbol, fromUsd, type FxRates } from './currency';

export const DEAL_COLORS: Record<string, string> = {
  Equity: 'var(--viz-1)',
  Royalty: 'var(--viz-2)',
};

/**
 * Formats money identically on the server and in every browser (built-in
 * compact notation differs between ICU versions, e.g. "$2.8m" vs "$2.8M",
 * which breaks hydration).
 */
export function formatMoney(amount: number, currency = BASE_CURRENCY, compact = false) {
  const sym = currencySymbol(currency);
  const sign = amount < 0 ? '-' : '';
  const a = Math.abs(amount);
  if (compact) {
    const units: [number, string][] = [[1e9, 'bn'], [1e6, 'm'], [1e3, 'k']];
    for (const [v, u] of units) {
      if (a >= v) {
        const n = a / v;
        const txt = (n >= 100 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString());
        return `${sign}${sym}${txt}${u}`;
      }
    }
  }
  const whole = Math.round(a).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${sym}${whole}`;
}

/** Exact money from minor units (cents), always with two decimals. Accepts the decimal strings the API returns. */
export function formatMinor(minor: string | number | bigint | null | undefined, currency = BASE_CURRENCY) {
  if (minor === null || minor === undefined) return '—';
  const v = BigInt(minor);
  const neg = v < 0n;
  const a = neg ? -v : v;
  const whole = (a / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = (a % 100n).toString().padStart(2, '0');
  const sym = currencySymbol(currency);
  return `${neg ? '-' : ''}${sym}${whole}.${cents}`;
}

/**
 * The approximate local equivalent of a USD amount, e.g. "≈ KSh 129,000",
 * or '' when the user's currency is USD or no exchange rate is known.
 */
export function formatApprox(usd: number, currency: string | null | undefined, fx: Pick<FxRates, 'rates'> | null | undefined, compact = false) {
  if (!currency || currency.toUpperCase() === BASE_CURRENCY) return '';
  const local = fromUsd(usd, currency, fx);
  return local === null ? '' : `≈ ${formatMoney(local, currency.toUpperCase(), compact)}`;
}
