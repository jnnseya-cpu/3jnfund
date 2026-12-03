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
    .array(z.object({ year: z.number().int().min(1).max(10), revenueUsd: usd, costsUsd: usd, profitUsd: usd, cashUsd: usd }))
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
});
export type RaiseVisuals = z.output<typeof RaiseVisuals>;

/** Accepts stored or submitted visuals, dropping anything malformed instead of failing the raise. */
export function cleanVisuals(v: unknown): RaiseVisuals | null {
  if (!v || typeof v !== 'object') return null;
  const r = RaiseVisuals.safeParse(v);
  return r.success ? r.data : null;
}
