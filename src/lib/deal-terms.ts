/**
 * The two kinds of offer on 3JN Fund, and the rules each must follow.
 * Shared by the server (which enforces them) and the screens (which explain them).
 *
 * Equity share: investors buy shares. The founder always keeps control.
 * Royalty / revenue share: investors receive a slice of the company's revenue,
 * paid out regularly, until they have been repaid an agreed multiple of what
 * they put in, or the term ends, whichever comes first.
 */

export type OfferType = 'Equity' | 'Royalty';

export const EQUITY_RULES = {
  /** The founder must always keep at least this much of the company. */
  founderMinPct: 51,
  /** All investors together can hold at most this much. */
  investorPoolMaxPct: 49,
  /** No single investor may hold more than this much of the company. */
  singleInvestorMaxPct: 15,
} as const;

export const ROYALTY_RULES = {
  revenueShareMaxPct: 30,
  repaymentCapMin: 1.1,
  repaymentCapMax: 3,
  termMonthsMin: 12,
  termMonthsMax: 120,
} as const;

export const PAYOUT_FREQUENCIES = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'ANNUALLY', label: 'Yearly' },
] as const;
export type PayoutFrequency = (typeof PAYOUT_FREQUENCIES)[number]['value'];

export const frequencyLabel = (f: string) => PAYOUT_FREQUENCIES.find((x) => x.value === f)?.label ?? f;
/** "month", "quarter" or "year". */
export const periodWord = (f: string) => ({ MONTHLY: 'month', QUARTERLY: 'quarter', ANNUALLY: 'year' })[f] ?? 'period';

type Terms = {
  type: string;
  fundingTarget: number;
  equityOffered: number;
  profitShareOffered: number;
  royaltyRepaymentCap?: number;
  royaltyTermMonths?: number;
  royaltyPayoutFrequency?: string;
};

/** Share of the company an equity investment buys, in percent. */
export function equityStakeFor(amount: number, t: Pick<Terms, 'fundingTarget' | 'equityOffered'>) {
  return t.fundingTarget > 0 ? (amount / t.fundingTarget) * t.equityOffered : 0;
}

/** Share of the company's revenue a royalty investment receives, in percent. */
export function revenueShareFor(amount: number, t: Pick<Terms, 'fundingTarget' | 'profitShareOffered'>) {
  return t.fundingTarget > 0 ? (amount / t.fundingTarget) * t.profitShareOffered : 0;
}

/** The most an equity investor may put in without passing the single-investor cap. */
export function equityMaxInvestment(t: Pick<Terms, 'fundingTarget' | 'equityOffered'>) {
  if (t.equityOffered <= 0) return t.fundingTarget;
  return Math.floor((EQUITY_RULES.singleInvestorMaxPct / t.equityOffered) * t.fundingTarget);
}

/** One-line summary of what an offer gives investors. */
export function offerSummary(t: Terms) {
  if (t.type === 'Royalty') {
    return `${t.profitShareOffered}% of revenue · up to ${t.royaltyRepaymentCap ?? 1.5}× back`;
  }
  return `${t.equityOffered}% equity`;
}

/** Checks a founder's terms. Returns a plain-English problem, or null if the terms are fine. */
export function termsProblem(t: Terms): string | null {
  if (t.type === 'Royalty') {
    if (!(t.profitShareOffered > 0)) return 'Set the share of revenue investors will receive.';
    if (t.profitShareOffered > ROYALTY_RULES.revenueShareMaxPct) return `The revenue share can be at most ${ROYALTY_RULES.revenueShareMaxPct}%.`;
    const cap = t.royaltyRepaymentCap ?? 0;
    if (cap < ROYALTY_RULES.repaymentCapMin || cap > ROYALTY_RULES.repaymentCapMax) {
      return `The repayment cap must be between ${ROYALTY_RULES.repaymentCapMin}× and ${ROYALTY_RULES.repaymentCapMax}× the amount invested.`;
    }
    const term = t.royaltyTermMonths ?? 0;
    if (term < ROYALTY_RULES.termMonthsMin || term > ROYALTY_RULES.termMonthsMax) {
      return `The term must be between ${ROYALTY_RULES.termMonthsMin} and ${ROYALTY_RULES.termMonthsMax} months.`;
    }
    return null;
  }
  if (!(t.equityOffered > 0)) return 'Set how much of the company you are offering to investors.';
  if (t.equityOffered > EQUITY_RULES.investorPoolMaxPct) {
    return `You can offer at most ${EQUITY_RULES.investorPoolMaxPct}% of your company, so you always keep at least ${EQUITY_RULES.founderMinPct}%.`;
  }
  return null;
}
