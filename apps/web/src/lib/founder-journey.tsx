'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { FieldValues, Path, PathValue, UseFormReturn } from 'react-hook-form';
import { ArrowRight, Check } from 'lucide-react';
import { PersistenceEngine } from '@/lib/persistence/autosave';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The founder's plan, built step by step with the AI tools and carried from one tool to the next:
 *   1 Idea (Niche finder) → 2 Readiness → 3 Terms → 4 Projections → 5 Pitch → 6 Start the raise.
 * It is saved on the account (drafts: founderJourney/current), so it follows the founder across devices.
 * Each tool pre-fills its form from it and adds its own results; "Start a raise" is filled from all of it.
 */
export type FounderJourney = {
  /** The business, as far as it is known. Any tool may fill in what is still empty. */
  business: {
    title?: string;
    sector?: string;
    location?: string;
    description?: string;
    targetAudience?: string;
    businessModel?: string;
    stage?: string;
    fundingType?: 'Equity' | 'Royalty';
    /** Amount the founder needs, in USD. */
    targetAmount?: number;
  };
  /** Step 1: the niche the founder picked in the Niche finder. */
  idea?: { name: string; summary?: string; at: string };
  /** Step 2: readiness check. */
  readiness?: { score?: number; summary?: string; at: string };
  /** Step 3: suggested terms. */
  terms?: {
    fundingType?: 'Equity' | 'Royalty';
    targetAmount?: number;
    minimumInvestment?: number;
    equityOffered?: number;
    profitShareOffered?: number;
    repaymentCap?: number;
    termMonths?: number;
    payoutFrequency?: string;
    campaignDays?: number;
    summary?: string;
    at: string;
  };
  /** Step 4: financial projections, as short texts the raise page shows investors. */
  projections?: {
    revenueForecast?: string;
    expenseForecast?: string;
    profitForecast?: string;
    cashFlowForecast?: string;
    breakEvenAnalysis?: string;
    useOfFunds?: string;
    /** What investors could receive (royalty repayment schedule or equity valuation path). */
    investorReturns?: string;
    at: string;
  };
  /** Step 5: the campaign pitch. */
  pitch?: { headline?: string; shortPitch?: string; fullPitch?: string; investorFaq?: string; riskNote?: string; at: string };
};

const EMPTY: FounderJourney = { business: {} };
const COLLECTION = 'founderJourney';
const DOC = 'current';

export const JOURNEY_STEPS = [
  { key: 'idea', href: '/dashboard/niche-finder', label: 'Idea' },
  { key: 'readiness', href: '/dashboard/readiness', label: 'Readiness' },
  { key: 'terms', href: '/dashboard/suggest-terms', label: 'Terms' },
  { key: 'projections', href: '/dashboard/financial-projections', label: 'Projections' },
  { key: 'pitch', href: '/dashboard/create-campaign', label: 'Pitch' },
  { key: 'raise', href: '/dashboard/create-project', label: 'Start the raise' },
] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number]['key'];

/** Fills only the fields that are still empty, so nothing the founder typed is overwritten. */
export function fillEmpty<T extends Record<string, unknown>>(current: T, from: Partial<T>): T {
  const out = { ...current };
  for (const [k, v] of Object.entries(from)) {
    const cur = out[k as keyof T];
    const empty = cur === undefined || cur === null || cur === '' || (typeof cur === 'number' && cur === 0);
    if (empty && v !== undefined && v !== null && v !== '') out[k as keyof T] = v as T[keyof T];
  }
  return out;
}

/**
 * Pre-fills a form from the plan: only the fields the founder has not touched yet get a value
 * (a default such as "1000" counts as untouched). Call it once, when the plan has loaded.
 */
export function prefillUntouched<T extends FieldValues>(form: UseFormReturn<T>, from: Partial<Record<Path<T>, unknown>>) {
  for (const [k, v] of Object.entries(from) as [Path<T>, unknown][]) {
    if (v === undefined || v === null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) continue;
    if (form.getFieldState(k).isDirty) continue;
    form.setValue(k, v as PathValue<T, Path<T>>, { shouldDirty: false });
  }
}

/** Keeps a value only if it is one of the options a select offers (e.g. a sector or a country). */
export const oneOf = (value: string | undefined, options: readonly string[]) => (value && options.includes(value) ? value : undefined);

/** True when nothing has been added to the plan yet. */
export function isJourneyEmpty(j: FounderJourney | null) {
  if (!j) return true;
  if (j.idea || j.readiness || j.terms || j.projections || j.pitch) return false;
  return !Object.values(j.business ?? {}).some((v) => v !== undefined && v !== null && v !== '' && v !== 0);
}

type Translate = (text: string, vars?: Record<string, string | number>) => string;

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** One readable line about the offer in the suggested terms, e.g. "Offer to investors: 10% of the company." */
export function offerLine(terms: FounderJourney['terms'], t: Translate) {
  if (!terms) return '';
  const lines: string[] = [];
  if (terms.targetAmount) lines.push(t('Amount to raise: {amount}', { amount: usd(terms.targetAmount) }));
  if (terms.fundingType === 'Royalty' && terms.profitShareOffered) {
    lines.push(
      terms.repaymentCap
        ? t('Offer to investors: {pct}% of revenue until they have received {cap}× their money.', { pct: terms.profitShareOffered, cap: terms.repaymentCap })
        : t('Offer to investors: {pct}% of revenue.', { pct: terms.profitShareOffered })
    );
  } else if (terms.equityOffered) {
    lines.push(t('Offer to investors: {pct}% of the company.', { pct: terms.equityOffered }));
  }
  return lines.join(' ');
}

/**
 * The business described from the plan, for the description box of the next tool. With `terms` and
 * `readiness` it also adds the offer and the readiness review (used by the Pitch writer).
 */
export function planDescription(j: FounderJourney | null, t: Translate, opts: { terms?: boolean; readiness?: boolean } = {}) {
  if (!j) return '';
  const b = j.business ?? {};
  const parts: string[] = [];
  const base = b.description || (j.idea ? [j.idea.name, j.idea.summary].filter(Boolean).join(': ') : '');
  if (base) parts.push(base);
  if (b.targetAudience && !base.includes(b.targetAudience)) parts.push(t('Customers: {text}', { text: b.targetAudience }));
  if (opts.terms) {
    const line = offerLine(j.terms, t);
    if (line) parts.push(line);
  }
  if (opts.readiness && j.readiness?.summary) parts.push(t('Readiness review: {text}', { text: j.readiness.summary }));
  return parts.join('\n\n');
}

/**
 * Loads the founder's plan and saves updates. `update` merges: pass only what changed, e.g.
 * update({ readiness: { score, summary, at } , business: { stage } }).
 */
export function useFounderJourney() {
  const [journey, setJourney] = useState<FounderJourney | null>(null);

  useEffect(() => {
    let alive = true;
    PersistenceEngine.retrieve<FounderJourney>(COLLECTION, DOC)
      .then((j) => alive && setJourney({ ...EMPTY, ...(j ?? {}), business: { ...(j?.business ?? {}) } }))
      .catch(() => alive && setJourney(EMPTY));
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback(async (patch: Partial<FounderJourney>, summary?: string) => {
    let next: FounderJourney = EMPTY;
    setJourney((cur) => {
      const base = cur ?? EMPTY;
      next = { ...base, ...patch, business: { ...base.business, ...(patch.business ?? {}) } };
      return next;
    });
    try {
      await PersistenceEngine.autosave({ collection: COLLECTION, docId: DOC, data: next, changeSummary: summary });
    } catch {
      // Saving the plan must never block a tool; it is saved again on the next step.
    }
  }, []);

  const reset = useCallback(async () => {
    setJourney(EMPTY);
    try {
      await PersistenceEngine.autosave({ collection: COLLECTION, docId: DOC, data: EMPTY, changeSummary: 'Started a new plan' });
    } catch {
      // ignore
    }
  }, []);

  return { journey, loaded: journey !== null, update, reset };
}

const done = (j: FounderJourney | null, key: JourneyStep) => (key === 'raise' ? false : Boolean(j?.[key as Exclude<JourneyStep, 'raise'>]));

/** The step bar shown at the top of each AI tool and of "Start a raise". */
export function JourneySteps({ current, journey }: { current: JourneyStep; journey: FounderJourney | null }) {
  const { t } = useI18n();
  const i = JOURNEY_STEPS.findIndex((s) => s.key === current);
  const next = JOURNEY_STEPS[i + 1];
  return (
    <nav aria-label={t('Your plan, step by step')} className="panel space-y-3 p-4">
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {JOURNEY_STEPS.map((s, n) => {
          const isDone = done(journey, s.key);
          const isCurrent = s.key === current;
          return (
            <li key={s.key} className="flex items-center gap-2">
              <Link
                href={s.href}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 transition-colors',
                  isCurrent ? 'border-[#d9c99f] bg-[#d9c99f]/15 text-white' : isDone ? 'border-[#0aac23]/40 text-[#53c556]' : 'hairline text-[hsl(var(--lux-muted))] hover:text-white'
                )}
              >
                {isDone ? <Check size={12} /> : <span className="tnum">{n + 1}</span>}
                {t(s.label)}
              </Link>
              {n < JOURNEY_STEPS.length - 1 && <span aria-hidden className="text-[hsl(var(--lux-faint))]">›</span>}
            </li>
          );
        })}
      </ol>
      {next && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-[hsl(var(--lux-muted))]">{t('What you enter and what the AI produces here carries over to the next steps.')}</span>
          <Link href={next.href} className="inline-flex items-center gap-1 font-semibold text-[#d9c99f] hover:underline">
            {t('Next step: {step}', { step: t(next.label) })} <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </nav>
  );
}

/** Shown after a tool has added its result to the plan, with the link to the next step. */
export function JourneySaved({ current, message }: { current: JourneyStep; message?: string }) {
  const { t } = useI18n();
  const i = JOURNEY_STEPS.findIndex((s) => s.key === current);
  const next = JOURNEY_STEPS[i + 1];
  return (
    <div role="status" className="panel flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
      <span className="inline-flex items-center gap-2 font-semibold text-[#53c556]">
        <Check size={14} /> {message ?? t('Saved to your plan.')}
      </span>
      {next && (
        <Link href={next.href} className="inline-flex items-center gap-1 font-semibold text-[#d9c99f] hover:underline">
          {t('Next step: {step}', { step: t(next.label) })} <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}
