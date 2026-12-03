import 'server-only';
import { z } from 'zod';
import { desc, eq, isNull } from 'drizzle-orm';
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
    .describe('Each line of the use of funds, with its amount in US dollars and a short label (under 80 characters). When the texts give percentages, the amount is that percentage of amountRaisedUsd. Empty if the texts give neither.'),
  years: z
    .array(z.object({ year: z.number().int(), revenueUsd: z.number(), costsUsd: z.number(), profitUsd: z.number(), cashUsd: z.number().nullable() }))
    .describe('Year 1, 2, 3 (numbered from the raise, not calendar years): revenue, total costs, profit (negative for a loss) and cash at year end (null when the texts do not state it), exactly as the forecast texts state them. Empty if they give no yearly figures.'),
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
  // Tried already: again only after an hour (the AI may have been unavailable), never on every view.
  const tried = c?.extractedAt ? Date.parse(c.extractedAt) : NaN;
  return !complete(c) && !(Date.now() - tried < 3_600_000);
}

/** Fills in the charts of a raise that lacks them. Safe to call often: it does nothing when they are already there. */
export async function fillRaiseVisuals(projectId: string, opts: { redraw?: boolean } = {}) {
  if (running.has(projectId)) return null;
  const db = getDb();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!p) return null;
  // Redrawing (the texts were rewritten): only the costing of the whole business is kept.
  const have = opts.redraw ? cleanVisuals({ scope: cleanVisuals(p.visuals)?.scope ?? null }) : cleanVisuals(p.visuals);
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
  } catch (e) {
    // AI not set up or unavailable: the page keeps its text layout, and this is tried again later.
    console.error('[raise-visuals] could not draw the charts', projectId, e instanceof Error ? e.message : e);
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

/** Raises still without their charts (any stage, newest first): drawn one after another, a few at a time. */
export async function fillMissingVisuals(limit = 5) {
  const db = getDb();
  const rows = await db
    .select({ id: schema.projects.id, visuals: schema.projects.visuals, useOfFunds: schema.projects.useOfFunds, revenueForecast: schema.projects.revenueForecast })
    .from(schema.projects)
    .where(isNull(schema.projects.withdrawnAt))
    .orderBy(desc(schema.projects.updatedAt))
    .limit(200);
  const todo = rows.filter((r) => (r.useOfFunds || r.revenueForecast) && needsVisuals(r.visuals)).slice(0, limit);
  let drawn = 0;
  for (const r of todo) if (await fillRaiseVisuals(r.id).catch(() => null)) drawn++;
  return { checked: todo.length, drawn };
}
