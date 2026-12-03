import 'server-only';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { runAi } from '../ai/gateway';
import { getDb, schema } from '../db';
import { cleanVisuals, type RaiseVisuals } from '@3jn/shared/visuals';

/**
 * A raise's charts and workflows (money split, forecast, how the business makes money, milestones), taken
 * from the raise's own texts when it has none saved: raises written before the charts existed, or a draft
 * whose figures came back unusable. Nothing is invented: only figures the texts already state are used.
 */
const Extracted = z.object({
  useOfFunds: z
    .array(z.object({ label: z.string(), amountUsd: z.number() }))
    .describe('Each line of the use of funds as written, with its amount in US dollars (short label, under 80 characters). Empty if the texts give no amounts.'),
  years: z
    .array(z.object({ year: z.number().int(), revenueUsd: z.number(), costsUsd: z.number(), profitUsd: z.number(), cashUsd: z.number() }))
    .describe('Year 1, 2, 3 (numbered from the raise, not calendar years): revenue, total costs, profit (negative for a loss) and cash at year end, exactly as the forecast texts state them. Empty if they give no yearly figures.'),
  breakEvenMonth: z.number().int().nullable().describe('The month after the raise when the business first covers its costs, as the texts state it, or null.'),
  businessFlow: z
    .array(z.object({ step: z.string(), detail: z.string() }))
    .describe('How the business makes money as 3 to 6 steps in order, from where its inputs come from to who pays it, from the description. Short step names (2 to 4 words), one sentence of detail each.'),
  milestones: z
    .array(z.object({ month: z.number().int(), what: z.string() }))
    .describe('What happens after the raise, with the month (0 = when the raise closes), only where the texts give a timing. 4 to 8 items, each under 100 characters.'),
});

const SYSTEM = `You turn an investment raise's own texts into the figures for its charts. Use only what the texts state:
copy amounts and years exactly, never estimate or invent a figure. Leave a list empty when the texts do not give it.`;

const running = new Set<string>();

const complete = (v: RaiseVisuals | null) => !!v && v.useOfFunds.length > 0 && v.years.length > 0 && v.businessFlow.length > 1;

/** Whether a raise's charts are worth filling in from its texts: some are missing and that has not been tried. */
export function needsVisuals(v: unknown) {
  const c = cleanVisuals(v);
  // Tried already: again only after a day (the AI may have been unavailable), never on every view.
  const tried = c?.extractedAt ? Date.parse(c.extractedAt) : NaN;
  return !complete(c) && !(Date.now() - tried < 86_400_000);
}

/** Fills in the charts of a raise that lacks them. Safe to call often: it does nothing when they are already there. */
export async function fillRaiseVisuals(projectId: string) {
  if (running.has(projectId)) return null;
  const db = getDb();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!p) return null;
  const have = cleanVisuals(p.visuals);
  if (complete(have)) return have;
  running.add(projectId);
  try {
    const texts = {
      title: p.title,
      summary: p.shortSummary,
      description: p.fullDescription,
      amountRaisedUsd: Number(p.fundingRequestAmount) || null,
      useOfFunds: p.useOfFunds,
      revenueForecast: p.revenueForecast,
      expenseForecast: p.expenseForecast,
      profitForecast: p.profitForecast,
      cashFlowForecast: p.cashFlowForecast,
      breakEvenAnalysis: p.breakEvenAnalysis,
    };
    const r = await runAi({
      task: 'raise-visuals',
      system: SYSTEM,
      user: `The raise:\n${JSON.stringify(texts, null, 2)}`,
      output: Extracted,
      effort: 'low',
    });
    const got = r.output;
    // What was already saved wins; only the missing parts are filled in.
    const merged = cleanVisuals({
      useOfFunds: have?.useOfFunds.length ? have.useOfFunds : got.useOfFunds,
      years: have?.years.length ? have.years : got.years,
      breakEvenMonth: have?.breakEvenMonth ?? got.breakEvenMonth,
      businessFlow: have?.businessFlow.length ? have.businessFlow : got.businessFlow,
      milestones: have?.milestones.length ? have.milestones : got.milestones,
      scope: have?.scope ?? null,
      extractedAt: new Date().toISOString(),
    });
    if (merged) await db.update(schema.projects).set({ visuals: merged }).where(eq(schema.projects.id, projectId));
    return merged;
  } catch {
    // AI not set up or unavailable: the page keeps its text layout, and this is tried again tomorrow.
    await db
      .update(schema.projects)
      .set({ visuals: { ...(have ?? {}), extractedAt: new Date().toISOString() } })
      .where(eq(schema.projects.id, projectId))
      .catch(() => undefined);
    return have;
  } finally {
    running.delete(projectId);
  }
}
