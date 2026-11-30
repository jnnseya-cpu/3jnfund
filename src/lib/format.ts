/** Formatting helpers shared by server and client components. */

export const DEAL_COLORS: Record<string, string> = {
  Equity: 'var(--viz-1)',
  Royalty: 'var(--viz-2)',
};

const SYMBOLS: Record<string, string> = { GBP: '£', USD: '$', EUR: '€', KES: 'KSh ', NGN: '₦', ZAR: 'R ', GHS: 'GH₵' };

/**
 * Formats money identically on the server and in every browser (built-in
 * compact notation differs between ICU versions, e.g. "£2.8m" vs "£2.8M",
 * which breaks hydration).
 */
export function formatMoney(amount: number, currency = 'GBP', compact = false) {
  const sym = SYMBOLS[currency] ?? `${currency} `;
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
