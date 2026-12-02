'use client';

import { useState } from 'react';
import { Donut, Legend, ProgressRing, formatMoney } from '@/components/charts';
import { useT } from '@/lib/i18n';

const SLOTS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)', 'var(--viz-7)'];

export function UseOfFundsChart({ items, total, currency }: { items: { label: string; pct: number }[]; total: number; currency: string }) {
  const t = useT();
  const data = items.slice(0, 7).map((i, idx) => ({ key: i.label, label: i.label, value: i.pct, color: SLOTS[idx] }));
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <Donut data={data} size={170} thickness={18} label={t('Use of funds')} format={(v) => `${v}%`} center={<span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Use of')}<br />{t('funds')}</span>} />
      <div className="w-full flex-1">
        <Legend items={data.map((d) => ({ label: d.label, color: d.color, value: `${d.value}% · ${formatMoney((total * d.value) / 100, currency, true)}` }))} />
      </div>
    </div>
  );
}

export function ForecastChart({ series, currency, title }: { series: { label: string; value: number }[]; currency: string; title: string }) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((s) => s.value));
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-4 flex h-44 items-end gap-3 border-b border-[var(--viz-grid)]">
        {series.map((s, i) => (
          <div key={s.label} className="flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className={`tnum mb-1 text-center text-xs font-bold transition-opacity ${hover === i || i === series.length - 1 ? 'opacity-100' : 'opacity-0'}`}>{formatMoney(s.value, currency, true)}</span>
            <div className="w-full rounded-t-[4px] transition-[filter]" style={{ height: `${(s.value / max) * 85}%`, background: 'var(--viz-1)', filter: hover === i ? 'brightness(1.25)' : undefined }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3 text-center text-xs text-[hsl(var(--lux-muted))]">
        {series.map((s) => <span key={s.label} className="flex-1">{s.label}</span>)}
      </div>
      <p className="mt-2 text-[0.7rem] text-[hsl(var(--lux-faint))]">{t("Founder's forecast, not a guarantee.")}</p>
    </div>
  );
}

export function FundingRing({ pct, color }: { pct: number; color: string }) {
  const t = useT();
  return (
    <ProgressRing pct={pct} color={color} size={120} stroke={10}>
      <div className="text-center">
        <p className="tnum text-2xl font-extrabold">{Math.round(pct)}%</p>
        <p className="text-[0.62rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('funded')}</p>
      </div>
    </ProgressRing>
  );
}
