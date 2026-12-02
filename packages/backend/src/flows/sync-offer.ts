import 'server-only';
import { z } from 'zod';
import { runAi } from '../ai/gateway';

/**
 * When a founder changes the offer after the AI wrote the raise (amount, equity, revenue share, minimum investment),
 * the pitch, FAQ and forecasts still describe the old offer, and investors see two different deals. This brings the
 * texts in line with the final offer, changing only what contradicts it.
 */
export const SYNC_FIELDS = [
  'shortSummary', 'campaignHeadline', 'campaignShortPitch', 'campaignFullPitch', 'investorFaq', 'campaignRiskNote',
  'investorReturnSimulation', 'revenueForecast', 'expenseForecast', 'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'useOfFunds',
] as const;
export type SyncField = (typeof SYNC_FIELDS)[number];

const Out = z.object(Object.fromEntries(SYNC_FIELDS.map((f) => [f, z.string()])) as Record<SyncField, z.ZodString>);

const SYSTEM = `You keep a crowdfunding listing consistent with its final offer. The founder changed the offer after the texts
were written. Rewrite ONLY the parts of each text that contradict the final offer: the equity or revenue-share percentage,
the valuation it implies, the amount raised, the minimum or maximum investment, what an investor of a given amount gets,
and calculations built on them (recompute them from the final offer and say they are estimates). Keep everything else
word for word, in the same language and format. Never add claims, figures or promises that are not in the texts or the offer.
Return every field, unchanged where nothing contradicts the offer.`;

export async function syncTextsToOffer(offer: Record<string, unknown>, texts: Record<SyncField, string>) {
  const r = await runAi({
    task: 'raise:sync-offer',
    system: SYSTEM,
    user: `Final offer:\n${JSON.stringify(offer, null, 2)}\n\nTexts:\n${JSON.stringify(texts, null, 2)}`,
    output: Out,
    effort: 'medium',
  });
  const out: Partial<Record<SyncField, string>> = {};
  for (const f of SYNC_FIELDS) {
    const v = r.output[f]?.trim();
    // An empty answer for a field that had text means "unchanged".
    if (v && v !== texts[f]) out[f] = v;
  }
  return out;
}
