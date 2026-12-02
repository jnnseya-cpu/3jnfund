'use client';

import { Gauge, UserCheck } from 'lucide-react';
import { READINESS_COMPONENTS, type Readiness } from '@3jn/shared/readiness';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The AI readiness score (0-100): how complete, consistent and evidenced a raise is for investors, set by the
 * AI listing reviewer (or the Launch Copilot's plan). Shown everywhere the risk level is shown. 0 means not yet scored.
 */
export function readinessMeta(score: number | null | undefined) {
  if (!score) return null;
  if (score >= 80) return { label: 'Investor-ready', color: '#0aac23' };
  if (score >= 60) return { label: 'Nearly ready', color: '#7fbf3f' };
  if (score >= 40) return { label: 'Needs work', color: '#fbb315' };
  return { label: 'Not ready', color: '#f18a59' };
}

export function ReadinessBadge({ score, size = 'sm' }: { score?: number | null; size?: 'sm' | 'md' }) {
  const t = useT();
  const m = readinessMeta(score);
  const cls = cn('inline-flex items-center gap-1.5 rounded-full font-bold', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm');
  if (!m) {
    return (
      <span className={cn(cls, 'bg-white/[0.06] font-semibold text-[hsl(var(--lux-muted))]')}>
        <Gauge size={size === 'sm' ? 12 : 14} aria-hidden /> {t('Readiness pending')}
      </span>
    );
  }
  return (
    <span className={cls} style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)`, color: m.color }} title={t(m.label)}>
      <Gauge size={size === 'sm' ? 12 : 14} aria-hidden /> {t('Readiness {n}/100', { n: Math.round(score!) })}
    </span>
  );
}

const VERDICT: Record<string, { label: string; color: string }> = {
  STRONG_FIT: { label: 'Strong fit', color: '#0aac23' },
  WORKABLE: { label: 'Workable', color: '#7fbf3f' },
  STRETCH: { label: 'Stretch', color: '#fbb315' },
  MISMATCH: { label: 'Mismatch', color: '#f18a59' },
};

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n);

function Bar({ score }: { score: number }) {
  const m = readinessMeta(score) ?? readinessMeta(1)!;
  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, score))}%`, background: m.color }} />
    </div>
  );
}

/**
 * Readiness, laid out the same way as Niche Finder: the headline confidence, the six component scores with what each
 * measures, the founder fit (details only for the founder and staff) and the supporting figures from the raise.
 */
export function ReadinessPanel({ score, readiness }: { score?: number | null; readiness?: Readiness | null }) {
  const t = useT();
  const headline = readiness?.confidence ?? score;
  const m = readinessMeta(headline);
  const fit = readiness?.founderFit;
  const v = fit ? VERDICT[fit.verdict] : null;
  const sup = readiness?.supporting;
  const figures = sup
    ? ([
        [t('Addressable market'), sup.addressableMarketUsd != null ? usd(sup.addressableMarketUsd) : null],
        [t('Break-even'), sup.breakEvenMonths != null ? t('{n} months', { n: Math.round(sup.breakEvenMonths) }) : null],
        [t('Gross margin'), sup.grossMarginPct != null ? `${Math.round(sup.grossMarginPct)}%` : null],
        [t('Startup capital'), sup.startupCapitalUsd != null ? usd(sup.startupCapitalUsd) : null],
      ].filter(([, x]) => x) as [string, string][])
    : [];
  return (
    <div className="panel overflow-hidden">
      <div className="h-1" style={{ background: m?.color ?? 'var(--viz-grid)' }} />
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 lg:p-8">
        <div className="min-w-0 max-w-xl">
          <p className="eyebrow"><Gauge size={13} /> {t('AI readiness score')}</p>
          <h3 className="font-display mt-2 text-2xl" style={m ? { color: m.color } : undefined}>{m ? t(m.label) : t('Readiness pending')}</h3>
          <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            {t('Our confidence in this opportunity, scored the same way as Niche Finder: six components plus how well the founder fits the venture. Only exceptional raises clear 85. It is separate from the risk level.')}
          </p>
        </div>
        <div className="text-right">
          <p className="tnum text-4xl font-extrabold">{m ? Math.round(headline!) : '—'}<span className="text-lg text-[hsl(var(--lux-muted))]">/100</span></p>
          <p className="text-xs text-[hsl(var(--lux-muted))]">{t('Confidence')}</p>
        </div>
      </div>

      {readiness && (
        <div className="space-y-6 border-t border-white/[0.06] p-6 lg:p-8">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {READINESS_COMPONENTS.map((c) => {
              const x = readiness.components[c.key];
              if (!x) return null;
              return (
                <div key={c.key} className="rounded-2xl bg-white/[0.03] p-4" title={t(c.measures)}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-bold">{t(c.label)}</p>
                    <p className="tnum text-lg font-extrabold">{x.score}</p>
                  </div>
                  <Bar score={x.score} />
                  <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">{t(c.measures)}</p>
                  {x.note && <p className="mt-2 text-xs leading-relaxed text-[hsl(var(--lux-text)/0.85)]">{x.note}</p>}
                </div>
              );
            })}
          </div>

          {fit && v && (
            <div className="rounded-2xl bg-white/[0.03] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold"><UserCheck size={14} className="mr-1 inline" aria-hidden />{t('Founder fit')}</p>
                  <p className="mt-1 text-xs text-[hsl(var(--lux-faint))]">{t('The person, not the market: experience, skills, risk, timeline and capital against this venture.')}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: `color-mix(in srgb, ${v.color} 18%, transparent)`, color: v.color }}>{t(v.label)}</span>
                  <span className="tnum text-2xl font-extrabold">{fit.score}<span className="text-sm text-[hsl(var(--lux-muted))]">/100</span></span>
                </div>
              </div>
              {(fit.strengths?.length || fit.gaps?.length || fit.dealbreaker) ? (
                <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                  {!!fit.strengths?.length && (
                    <div><p className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Strengths')}</p><ul className="mt-1.5 list-disc space-y-1 pl-4">{fit.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>
                  )}
                  {!!fit.gaps?.length && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Gaps and how to bridge them')}</p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4">{fit.gaps.map((g, i) => <li key={g}>{g}{fit.bridges?.[i] ? <span className="text-[hsl(var(--lux-muted))]"> → {fit.bridges[i]}</span> : null}</li>)}</ul>
                    </div>
                  )}
                  {fit.dealbreaker && <p className="sm:col-span-2 rounded-xl bg-[#f18a59]/10 p-3 text-[#f18a59]"><strong>{t('Dealbreaker')}:</strong> {fit.dealbreaker}</p>}
                  <p className="sm:col-span-2 text-xs text-[hsl(var(--lux-faint))]">{t('Only you and the 3JN review team see these details.')}</p>
                </div>
              ) : null}
            </div>
          )}

          {figures.length > 0 && (
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {figures.map(([k, x]) => (
                <div key={k} className="rounded-2xl bg-white/[0.03] p-4">
                  <dt className="text-xs text-[hsl(var(--lux-muted))]">{k}</dt>
                  <dd className="tnum mt-1 text-lg font-extrabold">{x}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
