/**
 * Readiness, scored the same way as Niche Finder: a headline confidence (0-100, calibrated so only exceptional raises
 * clear 85), six component scores, a separate founder-fit score about the person, and supporting figures taken from
 * the raise (never invented).
 */
export const READINESS_COMPONENTS = [
  { key: 'prs', label: 'Project Readiness', measures: 'Regulatory simplicity, infrastructure, skill availability, capital intensity, time to first revenue' },
  { key: 'cs', label: 'Competitiveness', measures: 'Direct competitors, substitutes, fragmentation, price sensitivity, differentiation potential' },
  { key: 'pss', label: 'Prospect of Success', measures: 'Market pain intensity, revenue frequency, ability to pay, scalability, cash-flow stability' },
  { key: 'bps', label: 'Breakthrough Potential', measures: 'Novelty, unmet demand, technology enablement, timing advantage, defensibility' },
  { key: 'msp', label: 'Market Size Potential', measures: 'Size relative to comparable regional opportunities' },
  { key: 'ppp', label: 'Profitability Potential', measures: 'Gross-margin quality, LTV:CAC outlook, operating leverage' },
] as const;
export type ReadinessComponentKey = (typeof READINESS_COMPONENTS)[number]['key'];

export const FOUNDER_FIT_VERDICTS = ['STRONG_FIT', 'WORKABLE', 'STRETCH', 'MISMATCH'] as const;
export type FounderFitVerdict = (typeof FOUNDER_FIT_VERDICTS)[number];

export type Readiness = {
  confidence: number;
  components: Record<ReadinessComponentKey, { score: number; note: string }>;
  founderFit: {
    score: number;
    verdict: FounderFitVerdict;
    /** Shown to the founder and staff only (about a person). */
    strengths?: string[];
    gaps?: string[];
    bridges?: string[];
    dealbreaker?: string | null;
  };
  supporting: { addressableMarketUsd: number | null; breakEvenMonths: number | null; grossMarginPct: number | null; startupCapitalUsd: number | null };
  assessedAt: string;
};

/** What anyone may see: the scores and verdict, without the founder-fit details about the person. */
export function publicReadiness(r: Readiness | null | undefined): Readiness | null {
  if (!r) return null;
  const { strengths: _s, gaps: _g, bridges: _b, dealbreaker: _d, ...fit } = r.founderFit;
  return { ...r, founderFit: fit };
}
