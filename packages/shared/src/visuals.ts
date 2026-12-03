import { z } from 'zod';

/**
 * The figures behind a raise's charts and workflows, kept as numbers (not read back out of the texts):
 * how the money is split, the 3-year forecast, break-even, how the business makes money and what the money
 * does when. Written by the AI with the raise (Start a raise) and shown on the raise page.
 */
const label = z.string().trim().min(1).max(160);
const usd = z.number().finite().min(-1e10).max(1e10);

export const RaiseVisuals = z.object({
  /** How this raise's amount is split, in US dollars. */
  useOfFunds: z.array(z.object({ label, amountUsd: usd.min(0) })).max(12).default([]),
  /** Years 1 to 3 (or more), in US dollars. */
  years: z
    .array(z.object({ year: z.number().int().min(1).max(10), revenueUsd: usd, costsUsd: usd, profitUsd: usd, cashUsd: usd.nullable().default(null) }))
    .max(5)
    .default([]),
  /** The month the business is expected to start covering its costs, if it does within the forecast. */
  breakEvenMonth: z.number().int().min(1).max(120).nullable().default(null),
  /** How the business makes money, step by step (e.g. bottles collected -> machines -> pellets -> buyers). */
  businessFlow: z.array(z.object({ step: label, detail: z.string().trim().max(400).default('') })).max(8).default([]),
  /** What the money does, when (months after the raise closes). */
  milestones: z.array(z.object({ month: z.number().int().min(0).max(120), what: z.string().trim().min(1).max(300) })).max(10).default([]),
  /** Everything the business described needs, costed (can be more than this raise). */
  scope: z
    .object({ neededUsd: usd.min(0), items: z.array(z.object({ item: label, costUsd: usd.min(0) })).max(25).default([]) })
    .nullable()
    .default(null),
  /** When the figures were last taken from the raise's own texts (so that is tried once, not on every view). */
  extractedAt: z.string().max(40).nullable().default(null),
});
export type RaiseVisuals = z.output<typeof RaiseVisuals>;

type Loose = Record<string, unknown>;
const num = (x: unknown) => (typeof x === 'number' ? x : typeof x === 'string' ? Number(x.replace(/[^0-9.-]/g, '')) : NaN);
const money = (x: unknown) => {
  const n = num(x);
  return Number.isFinite(n) ? Math.max(-1e10, Math.min(1e10, n)) : null;
};
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const list = (x: unknown) => (Array.isArray(x) ? (x.filter((i) => i && typeof i === 'object') as Loose[]) : []);

/**
 * Accepts stored or submitted visuals, repairing what it can (long texts shortened, calendar years turned into
 * year 1, 2, 3, extra items dropped) so one odd figure never costs the raise all of its charts.
 */
export function cleanVisuals(v: unknown): RaiseVisuals | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Loose;
  const useOfFunds = list(o.useOfFunds)
    .map((i) => ({ label: text(i.label, 160), amountUsd: money(i.amountUsd) }))
    .filter((i): i is { label: string; amountUsd: number } => !!i.label && i.amountUsd !== null && i.amountUsd > 0)
    .slice(0, 12);
  const rawYears = list(o.years)
    .map((i) => ({ year: num(i.year), revenueUsd: money(i.revenueUsd), costsUsd: money(i.costsUsd), profitUsd: money(i.profitUsd), cashUsd: money(i.cashUsd) }))
    .filter((i) => i.revenueUsd !== null && i.costsUsd !== null);
  // Years are "year 1, 2, 3" after the raise; a calendar year (2027) is numbered by its order instead.
  const years = [...rawYears]
    .sort((a, b) => (Number.isFinite(a.year) && Number.isFinite(b.year) ? a.year - b.year : 0))
    .slice(0, 5)
    .map((y, i) => ({
      year: Number.isInteger(y.year) && y.year >= 1 && y.year <= 10 ? y.year : i + 1,
      revenueUsd: y.revenueUsd as number,
      costsUsd: y.costsUsd as number,
      profitUsd: y.profitUsd ?? (y.revenueUsd as number) - (y.costsUsd as number),
      cashUsd: y.cashUsd,
    }));
  const be = num(o.breakEvenMonth);
  const businessFlow = list(o.businessFlow)
    .map((i) => ({ step: text(i.step, 160), detail: text(i.detail, 400) }))
    .filter((i) => i.step)
    .slice(0, 8);
  const milestones = list(o.milestones)
    .map((i) => ({ month: Math.round(num(i.month)), what: text(i.what, 300) }))
    .filter((i) => Number.isFinite(i.month) && i.what)
    .map((i) => ({ ...i, month: Math.max(0, Math.min(120, i.month)) }))
    .sort((a, b) => a.month - b.month)
    .slice(0, 10);
  const sc = o.scope && typeof o.scope === 'object' ? (o.scope as Loose) : null;
  const needed = sc ? money(sc.neededUsd) : null;
  const scope = sc && needed !== null && needed > 0
    ? {
        neededUsd: needed,
        items: list(sc.items)
          .map((i) => ({ item: text(i.item, 160), costUsd: money(i.costUsd) }))
          .filter((i): i is { item: string; costUsd: number } => !!i.item && i.costUsd !== null && i.costUsd > 0)
          .sort((a, b) => b.costUsd - a.costUsd)
          .slice(0, 25),
      }
    : null;
  const r = RaiseVisuals.safeParse({
    useOfFunds,
    years,
    breakEvenMonth: Number.isInteger(be) && be >= 1 && be <= 120 ? be : null,
    businessFlow,
    milestones,
    scope,
    extractedAt: typeof o.extractedAt === 'string' ? o.extractedAt.slice(0, 40) : null,
  });
  if (!r.success) return null;
  const d = r.data;
  return d.useOfFunds.length || d.years.length || d.businessFlow.length || d.milestones.length || d.scope || d.extractedAt ? d : null;
}
