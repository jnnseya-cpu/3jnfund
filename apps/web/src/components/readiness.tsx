'use client';

import { Gauge } from 'lucide-react';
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

/** The readiness score with what it means, next to the risk assessment. */
export function ReadinessPanel({ score }: { score?: number | null }) {
  const t = useT();
  const m = readinessMeta(score);
  return (
    <div className="panel overflow-hidden">
      <div className="h-1" style={{ background: m?.color ?? 'var(--viz-grid)' }} />
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 lg:p-8">
        <div className="min-w-0 max-w-xl">
          <p className="eyebrow"><Gauge size={13} /> {t('AI readiness score')}</p>
          <h3 className="font-display mt-2 text-2xl" style={m ? { color: m.color } : undefined}>{m ? t(m.label) : t('Readiness pending')}</h3>
          <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            {t('How complete, consistent and evidenced this raise is for investors: clear plan, numbers that add up, honest risks. It is separate from the risk level, which is about the business itself.')}
          </p>
        </div>
        <div className="text-right">
          <p className="tnum text-4xl font-extrabold">{m ? Math.round(score!) : '—'}<span className="text-lg text-[hsl(var(--lux-muted))]">/100</span></p>
          <p className="text-xs text-[hsl(var(--lux-muted))]">{t('Higher means more ready')}</p>
        </div>
      </div>
    </div>
  );
}
