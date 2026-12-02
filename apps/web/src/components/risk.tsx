'use client';

import { useState } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck, Shield, Sparkles, HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import type { ProjectRisk, RiskLevel } from '@3jn/shared/types';
import { cn } from '@/lib/utils';
import { SourceList } from './sources';
import { useI18n, useT } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

/** Status colours (fixed, never reused for data series), always shown with an icon and a label. */
export const RISK_META: Record<RiskLevel, { label: string; short: string; color: string; icon: typeof Shield; blurb: string }> = {
  LOWER: { label: 'Lower risk', short: 'Lower', color: '#0aac23', icon: ShieldCheck, blurb: 'Fewer warning signs than most deals on 3JN Fund.' },
  MODERATE: { label: 'Moderate risk', short: 'Moderate', color: '#fbb315', icon: Shield, blurb: 'Some areas need care. Read the key risks.' },
  HIGH: { label: 'High risk', short: 'High', color: '#f18a59', icon: AlertTriangle, blurb: 'Several significant risks. Invest only what you can afford to lose.' },
  VERY_HIGH: { label: 'Very high risk', short: 'Very high', color: '#dc3c3d', icon: ShieldAlert, blurb: 'Serious risks identified. Suitable only for experienced investors.' },
};
export const RISK_LEVELS: RiskLevel[] = ['LOWER', 'MODERATE', 'HIGH', 'VERY_HIGH'];

export function RiskBadge({ risk, size = 'sm' }: { risk?: ProjectRisk; size?: 'sm' | 'md' }) {
  const t = useT();
  if (!risk) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] font-semibold text-[hsl(var(--lux-muted))]', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm')}>
        <HelpCircle size={size === 'sm' ? 12 : 14} /> {t('Risk assessment pending')}
      </span>
    );
  }
  const m = RISK_META[risk.level];
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full font-bold', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm')}
      style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)`, color: m.color }}
      title={t('{level} · score {score}/100', { level: t(m.label), score: risk.score })}
    >
      <m.icon size={size === 'sm' ? 12 : 14} aria-hidden /> {t(m.label)}
    </span>
  );
}

/** Horizontal 4-step meter showing where the score sits. */
export function RiskMeter({ score }: { score: number }) {
  const t = useT();
  const bands: [RiskLevel, number, number][] = [['LOWER', 0, 35], ['MODERATE', 35, 55], ['HIGH', 55, 75], ['VERY_HIGH', 75, 100]];
  return (
    <div className="relative pt-5" role="img" aria-label={t('Risk score {score} out of 100', { score })}>
      <div className="flex h-2.5 gap-[3px]">
        {bands.map(([k, a, b]) => (
          <div key={k} className="h-full rounded-full" style={{ width: `${b - a}%`, background: RISK_META[k].color, opacity: score >= a && score < (k === 'VERY_HIGH' ? 101 : b) ? 1 : 0.28 }} />
        ))}
      </div>
      <div className="absolute top-0 -translate-x-1/2 text-[0.7rem] font-extrabold" style={{ left: `${Math.min(97, Math.max(3, score))}%` }}>
        ▼
      </div>
      <div className="mt-2 flex justify-between text-[0.68rem] text-[hsl(var(--lux-muted))]">
        <span>{t('Lower')}</span>
        <span>{t('Very high')}</span>
      </div>
    </div>
  );
}

function scoreColor(s: number) {
  return s <= 2 ? RISK_META.LOWER.color : s === 3 ? RISK_META.MODERATE.color : s === 4 ? RISK_META.HIGH.color : RISK_META.VERY_HIGH.color;
}

export function RiskPanel({ risk }: { risk?: ProjectRisk }) {
  const { t, lang } = useI18n();
  const [showAll, setShowAll] = useState(false);
  if (!risk) {
    return (
      <div className="panel p-6">
        <h3 className="text-lg font-bold">{t('Risk assessment')}</h3>
        <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">{t("Our AI risk analyst has not assessed this opportunity yet. Please read the founder's risk notes and the general risk warning before investing.")}</p>
      </div>
    );
  }
  const m = RISK_META[risk.level];
  return (
    <div className="panel overflow-hidden">
      <div className="h-1" style={{ background: m.color }} />
      <div className="p-6 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow"><Sparkles size={13} /> {t('AI risk assessment')}</p>
            <h3 className="font-display mt-2 flex items-center gap-3 text-3xl" style={{ color: m.color }}>
              <m.icon size={28} aria-hidden /> {t(m.label)}
            </h3>
            <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t(m.blurb)}</p>
          </div>
          <div className="text-right">
            <p className="tnum text-4xl font-extrabold">{risk.score}<span className="text-lg text-[hsl(var(--lux-muted))]">/100</span></p>
            <p className="text-xs text-[hsl(var(--lux-muted))]">{t('Higher means riskier')}</p>
          </div>
        </div>
        <RiskMeter score={risk.score} />
        <p className="mt-6 leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{risk.summary}</p>

        {risk.dimensions && (
          <div className="mt-8">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Risk by area')}</h4>
            <ul className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
              {risk.dimensions.map((d) => (
                <li key={d.key}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold">{t(d.label)}</span>
                    <span className="tnum shrink-0 font-bold" style={{ color: scoreColor(d.score) }}>{d.score}/5</span>
                  </div>
                  <div className="mt-1.5 flex gap-[3px]" aria-hidden>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i <= d.score ? scoreColor(d.score) : 'var(--viz-grid)' }} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[hsl(var(--lux-muted))]">{d.note}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {risk.keyRisks && risk.keyRisks.length > 0 && (
          <div className="mt-8">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Key risks')}</h4>
            <ul className="mt-4 space-y-3">
              {(showAll ? risk.keyRisks : risk.keyRisks.slice(0, 3)).map((r, i) => (
                <li key={i} className="rounded-2xl border hairline bg-white/[0.03] p-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded px-1.5 py-0.5 text-[0.65rem] font-extrabold uppercase" style={{ background: `color-mix(in srgb, ${r.severity === 'high' ? RISK_META.VERY_HIGH.color : r.severity === 'medium' ? RISK_META.HIGH.color : RISK_META.MODERATE.color} 22%, transparent)`, color: r.severity === 'high' ? RISK_META.VERY_HIGH.color : r.severity === 'medium' ? RISK_META.HIGH.color : RISK_META.MODERATE.color }}>
                      {t(r.severity)}
                    </span>
                    <span className="font-bold">{r.title}</span>
                  </div>
                  <p className="mt-2 text-sm text-[hsl(var(--lux-text)/0.85)]">{r.detail}</p>
                  {r.mitigation && <p className="mt-1.5 text-xs text-[hsl(var(--lux-muted))]"><strong className="text-white/80">{t('What reduces it:')}</strong> {r.mitigation}</p>}
                </li>
              ))}
            </ul>
            {risk.keyRisks.length > 3 && (
              <button onClick={() => setShowAll((v) => !v)} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f]">
                {showAll ? <>{t('Show fewer')} <ChevronUp size={14} /></> : <>{t('Show all {n} risks', { n: risk.keyRisks.length })} <ChevronDown size={14} /></>}
              </button>
            )}
          </div>
        )}

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {risk.strengths && risk.strengths.length > 0 && (
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('What reduces the risk')}</h4>
              <ul className="mt-3 space-y-2 text-sm">
                {risk.strengths.map((s, i) => <li key={i} className="flex gap-2"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#0aac23]" />{s}</li>)}
              </ul>
            </div>
          )}
          {risk.questionsForFounder && risk.questionsForFounder.length > 0 && (
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Questions to ask the founder')}</h4>
              <ul className="mt-3 space-y-2 text-sm">
                {risk.questionsForFounder.map((q, i) => <li key={i} className="flex gap-2"><HelpCircle size={15} className="mt-0.5 shrink-0 text-[#d9c99f]" />{q}</li>)}
              </ul>
            </div>
          )}
        </div>

        <SourceList sources={risk.sources} label={t('Evidence the analyst researched')} />

        <p className="mt-8 border-t hairline pt-4 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">
          {risk.isSample ? `${t('Sample assessment for demonstration.')} ` : ''}{t("Assessed by 3JN Fund's AI risk analyst on {date}. The level compares opportunities on this platform; all early-stage investing is high risk. This is not financial advice.", { date: new Date(risk.assessedAt).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'long', year: 'numeric' }) })}
        </p>
      </div>
    </div>
  );
}
