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
  /** No single person may hold more than this much of the company (spec: 2.5%). */
  singleInvestorMaxPct: 2.5,
  /** A connected group may hold at most this much (spec: 6%). Needs verified group data before it can be enforced. */
  groupMaxPct: 6,
} as const;

/** How long a raise stays open to investors: at least 1 month, at most 3 months. */
export const CAMPAIGN_RULES = { minDays: 30, maxDays: 90, defaultDays: 60 } as const;
export const clampCampaignDays = (days: number) =>
  Math.min(CAMPAIGN_RULES.maxDays, Math.max(CAMPAIGN_RULES.minDays, Math.round(days || CAMPAIGN_RULES.defaultDays)));

export const ROYALTY_RULES = {
  /** One person may hold at most 2.5/49 of the investor payout pool, mirroring the equity limit. */
  individualPoolShare: { num: 25, den: 490 },
  revenueShareMaxPct: 30,
  repaymentCapMin: 1.1,
  repaymentCapMax: 3,
  termMonthsMin: 12,
  termMonthsMax: 120,
} as const;

export const PAYOUT_BASES = [
  { value: 'NET_COLLECTED_REVENUE', label: 'Net collected revenue', short: 'revenue', grossLabel: 'Eligible cash collected', deductionsLabel: 'Exclusions (tax collected for authorities, verified refunds, chargebacks)' },
  { value: 'ADJUSTED_PROJECT_PROFIT', label: 'Adjusted project profit', short: 'profit', grossLabel: 'Project revenue', deductionsLabel: 'Allowable project costs under the agreement' },
] as const;
export type PayoutBasis = (typeof PAYOUT_BASES)[number]['value'];
export const basisMeta = (b: string) => PAYOUT_BASES.find((x) => x.value === b) ?? PAYOUT_BASES[0];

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
  royaltyPayoutBasis?: string;
};

/** Share of the company an equity investment buys, in percent. */
export function equityStakeFor(amount: number, t: Pick<Terms, 'fundingTarget' | 'equityOffered'>) {
  return t.fundingTarget > 0 ? (amount / t.fundingTarget) * t.equityOffered : 0;
}

/** Share of the company's revenue a royalty investment receives, in percent. */
export function revenueShareFor(amount: number, t: Pick<Terms, 'fundingTarget' | 'profitShareOffered'>) {
  return t.fundingTarget > 0 ? (amount / t.fundingTarget) * t.profitShareOffered : 0;
}

/** The most an equity investor may put in without passing the individual cap. */
export function equityMaxInvestment(t: Pick<Terms, 'fundingTarget' | 'equityOffered'>) {
  if (t.equityOffered <= 0) return t.fundingTarget;
  // Exact: floor(target x 2.5 / offered), computed on integers.
  return Math.floor((t.fundingTarget * EQUITY_RULES.singleInvestorMaxPct * 1000) / Math.round(t.equityOffered * 1000));
}

/** The most one person may put into a royalty raise: 2.5/49 of the payout pool. */
export function royaltyMaxInvestment(t: Pick<Terms, 'fundingTarget'>) {
  return Math.floor((t.fundingTarget * ROYALTY_RULES.individualPoolShare.num) / ROYALTY_RULES.individualPoolShare.den);
}

/** The most one investor may put in under the platform's concentration limits. */
export function maxInvestmentFor(t: Terms) {
  return t.type === 'Royalty' ? royaltyMaxInvestment(t) : equityMaxInvestment(t);
}

/** One-line summary of what an offer gives investors. */
export function offerSummary(t: Terms) {
  if (t.type === 'Royalty') {
    return `${t.profitShareOffered}% of ${basisMeta(t.royaltyPayoutBasis ?? '').short} · up to ${t.royaltyRepaymentCap ?? 1.5}× back`;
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
