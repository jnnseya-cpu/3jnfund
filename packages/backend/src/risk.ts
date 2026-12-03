import 'server-only';
import { desc, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { RiskAssessmentRow } from './db/schema';

export const RISK_DIMENSIONS = [
  { key: 'business', label: 'Business model & traction' },
  { key: 'financial', label: 'Financial health & forecasts' },
  { key: 'market', label: 'Market & competition' },
  { key: 'team', label: 'Founder & team' },
  { key: 'execution', label: 'Execution & operations' },
  { key: 'jurisdiction', label: 'Country, currency & regulation' },
  { key: 'terms', label: 'Deal terms & valuation' },
  { key: 'liquidity', label: 'Exit & liquidity' },
] as const;

export type RiskLevel = 'LOWER' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';

/** The level is derived from the score by fixed rules, never chosen freely by the model. */
export function levelForScore(score: number): RiskLevel {
  if (score < 35) return 'LOWER';
  if (score < 55) return 'MODERATE';
  if (score < 75) return 'HIGH';
  return 'VERY_HIGH';
}

/**
 * Overall score (0-100) from dimension scores (1-5): the average, pulled up by the
 * single worst area. Illiquidity is high for every crowdfunding deal, so it counts
 * in the average but not as the "worst area" (it would make every deal look alike).
 */
export function scoreFromDimensions(scores: number[], keys?: string[]) {
  if (!scores.length) return 100;
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const distinctive = keys ? scores.filter((_, i) => keys[i] !== 'liquidity') : scores;
  const worst = Math.max(...(distinctive.length ? distinctive : scores));
  const blended = 0.7 * avg + 0.3 * worst; // one severe weakness should pull the rating up
  return Math.round(((blended - 1) / 4) * 100);
}

export function toPublicRisk(r: RiskAssessmentRow, full = false) {
  const base = { level: r.level as RiskLevel, score: r.score, summary: r.summary, assessedAt: r.createdAt.toISOString(), isSample: r.isSample };
  if (!full) return base;
  return { ...base, dimensions: r.dimensions, keyRisks: r.keyRisks, strengths: r.strengths, questionsForFounder: r.questionsForFounder, sources: r.sources, fundingCheck: r.fundingCheck ?? null, provider: r.provider, model: r.model };
}
export type PublicRisk = ReturnType<typeof toPublicRisk> & Partial<{ dimensions: RiskAssessmentRow['dimensions']; keyRisks: RiskAssessmentRow['keyRisks']; strengths: string[]; questionsForFounder: string[]; sources: { title: string; url: string }[] }>;

/** Latest assessment for each project id. */
export async function latestRisks(projectIds: string[], full = false) {
  const map = new Map<string, PublicRisk>();
  if (!projectIds.length) return map;
  const rows = await getDb()
    .selectDistinctOn([schema.riskAssessments.projectId])
    .from(schema.riskAssessments)
    .where(inArray(schema.riskAssessments.projectId, projectIds))
    .orderBy(schema.riskAssessments.projectId, desc(schema.riskAssessments.createdAt));
  for (const r of rows) map.set(r.projectId, toPublicRisk(r, full) as PublicRisk);
  return map;
}

export async function staleLiveProjects(days = 7, limit = 20) {
  return getDb().execute<{ id: string }>(sql`
    select p.id from projects p
    left join lateral (select created_at from risk_assessments r where r.project_id = p.id order by created_at desc limit 1) ra on true
    where (p.status = 'LIVE' and (ra.created_at is null or ra.created_at < now() - (${days} || ' days')::interval))
       -- Raises waiting for review whose assessment never finished (e.g. cut off by a time limit).
       or (p.status in ('PENDING_REVIEW', 'SUBMITTED') and ra.created_at is null)
    limit ${limit}`);
}
