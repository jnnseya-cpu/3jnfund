import 'server-only';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from './db';
import { runAi } from './ai/gateway';
import { latestRisks } from './risk';
import { offerSummary } from '@3jn/shared/deal-terms';

/**
 * AI-written search and social-share text for each public raise page. Written when a raise goes live,
 * and by the daily run for any live raise without it. Facts come only from the raise itself.
 */
const SeoOut = z.object({
  title: z.string().describe('Search result title, at most 60 characters: the business name, what it is, the country, and "invest" or "crowdfunding".'),
  description: z.string().describe('Search result description, 140-160 characters: what the business does, the offer, the minimum investment, and a call to action.'),
  keywords: z.array(z.string()).describe('6-10 search phrases people would type to find this deal: sector + country + "invest", deal type + "crowdfunding", the product, and long-tail phrases.'),
  ogTitle: z.string().describe('A punchy social-share headline, at most 70 characters.'),
  ogDescription: z.string().describe('A social-share description, at most 200 characters, that makes people want to look.'),
});

const SYSTEM = `You write search-engine and social-share text for one raise on 3JN Fund, a worldwide equity and revenue-share crowdfunding platform.
Write for the people searching to invest in this kind of business, in English. Use only facts from the raise; never promise returns or say "guaranteed",
"safe" or "risk-free". Front-load the most searched words. Every line must be specific to this business, not generic.`;

const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

export async function refreshProjectSeo(projectId: string) {
  const db = getDb();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!p || !['LIVE', 'FUNDED'].includes(p.status) || p.hiddenAt || p.withdrawnAt) return null;
  const risk = (await latestRisks([p.id])).get(p.id);
  const facts = {
    name: p.title,
    sector: p.category,
    country: p.location,
    stage: p.investmentStage,
    dealType: p.type === 'Equity' ? 'equity (investors buy shares)' : 'revenue share (investors receive a share of revenue)',
    offer: offerSummary({ ...p, type: p.type, fundingTarget: p.fundingTarget }),
    target: `$${Math.round(p.fundingTarget).toLocaleString('en-US')}`,
    minimumInvestment: `$${Math.round(p.minimumInvestmentAmount).toLocaleString('en-US')}`,
    riskLevel: risk?.level,
    headline: p.campaignHeadline,
    summary: p.shortSummary,
    pitch: p.campaignShortPitch,
  };
  const r = await runAi({ task: 'seo:project', system: SYSTEM, user: `The raise:\n${JSON.stringify(facts, null, 2)}`, output: SeoOut, effort: 'medium' });
  const o = r.output;
  const seo = {
    title: cut(o.title.trim(), 60),
    description: cut(o.description.trim(), 160),
    keywords: o.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 10),
    ogTitle: cut(o.ogTitle.trim(), 70),
    ogDescription: cut(o.ogDescription.trim(), 200),
    generatedAt: new Date().toISOString(),
  };
  await db.update(schema.projects).set({ seo }).where(eq(schema.projects.id, p.id));
  return seo;
}

/** Live raises that have no AI search text yet. */
export async function projectsMissingSeo(limit = 5) {
  return getDb()
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(eq(schema.projects.status, 'LIVE'), isNull(schema.projects.seo)))
    .limit(limit);
}
