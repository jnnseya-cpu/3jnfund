'use client';

import { Fragment, useState } from 'react';
import { ArrowDown, ArrowRight, Flag, TrendingDown, TrendingUp } from 'lucide-react';
import type { RaiseVisuals } from '@3jn/shared/visuals';
import { Legend, formatMoney } from '@/components/charts';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * Charts and workflows on the raise page, drawn from the numbers saved with the raise (never read back out of
 * the texts). Colours: blue for revenue / this raise, orange for costs; text always in text colours.
 */

const REVENUE = 'var(--viz-1)';
const COSTS = 'var(--viz-2)';

/** Revenue and costs for each forecast year (one axis), with profit and year-end cash as labelled values below. */
export function ForecastBars({ years, breakEvenMonth, currency }: { years: RaiseVisuals['years']; breakEvenMonth: number | null; currency: string }) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...years.flatMap((y) => [y.revenueUsd, y.costsUsd]));
  const bar = (key: string, value: number, color: string, name: string) => (
    <div
      key={key}
      className="relative flex h-full w-full max-w-12 flex-col justify-end"
      onMouseEnter={() => setHover(key)}
      onMouseLeave={() => setHover(null)}
      onFocus={() => setHover(key)}
      onBlur={() => setHover(null)}
      tabIndex={0}
      aria-label={`${name}: ${formatMoney(value, currency)}`}
    >
      {hover === key && (
        <span className="tnum absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-[hsl(var(--lux-ink))] px-2 py-1 text-xs font-bold shadow-lg ring-1 ring-white/10">
          {name}: {formatMoney(value, currency, true)}
        </span>
      )}
      <div className="w-full rounded-t-[4px] transition-[filter]" style={{ height: `${Math.max(1, (Math.max(0, value) / max) * 100)}%`, background: color, filter: hover === key ? 'brightness(1.2)' : undefined }} />
    </div>
  );
  return (
    <figure className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <figcaption className="text-sm font-semibold">{t('Revenue and costs by year')}</figcaption>
        <div className="flex gap-5 text-xs">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: REVENUE }} aria-hidden />{t('Revenue')}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COSTS }} aria-hidden />{t('Costs')}</span>
        </div>
      </div>
      <div className="flex h-48 items-end gap-6 border-b border-[var(--viz-grid)] pt-8 sm:gap-10">
        {years.map((y) => (
          <div key={y.year} className="flex h-full flex-1 items-end justify-center gap-[2px]">
            {bar(`r${y.year}`, y.revenueUsd, REVENUE, t('Revenue'))}
            {bar(`c${y.year}`, y.costsUsd, COSTS, t('Costs'))}
          </div>
        ))}
      </div>
      <table className="tnum w-full text-center text-xs">
        <thead>
          <tr className="text-[hsl(var(--lux-muted))]">
            <th className="w-28 text-left font-normal" />
            {years.map((y) => <th key={y.year} className="pb-1 font-semibold">{t('Year {n}', { n: y.year })}</th>)}
          </tr>
        </thead>
        <tbody>
          {[
            [t('Revenue'), (y: RaiseVisuals['years'][number]) => y.revenueUsd],
            [t('Costs'), (y: RaiseVisuals['years'][number]) => y.costsUsd],
            [t('Profit or loss'), (y: RaiseVisuals['years'][number]) => y.profitUsd],
            ...(years.some((y) => y.cashUsd !== null) ? [[t('Cash at year end'), (y: RaiseVisuals['years'][number]) => y.cashUsd]] : []),
          ].map(([name, get]) => (
            <tr key={name as string} className="border-t border-white/5">
              <th className="py-1.5 text-left font-normal text-[hsl(var(--lux-muted))]">{name as string}</th>
              {years.map((y) => {
                const v = (get as (y: RaiseVisuals['years'][number]) => number | null)(y);
                const signed = name === t('Profit or loss');
                return (
                  <td key={y.year} className="py-1.5 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      {v !== null && signed && (v < 0 ? <TrendingDown size={12} className="hidden sm:block" aria-label={t('Loss')} /> : <TrendingUp size={12} className="hidden sm:block" aria-label={t('Profit')} />)}
                      {v === null ? '—' : formatMoney(v, currency, true)}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex items-center gap-2 text-sm">
        <Flag size={14} aria-hidden />
        {breakEvenMonth
          ? t('Break-even expected in month {n} after the raise closes.', { n: breakEvenMonth })
          : t('No break-even within the forecast period.')}
      </p>
      <p className="text-[0.7rem] text-[hsl(var(--lux-faint))]">{t("Founder's forecast, not a guarantee.")}</p>
    </figure>
  );
}

/** How the raise is split, as amounts that add up to the raise. */
export function FundsSplit({ items, currency }: { items: RaiseVisuals['useOfFunds']; currency: string }) {
  const t = useT();
  const total = items.reduce((a, i) => a + i.amountUsd, 0) || 1;
  const sorted = [...items].sort((a, b) => b.amountUsd - a.amountUsd);
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">{t('Where the money goes')}</figcaption>
      <ul className="space-y-3">
        {sorted.map((i) => {
          const pct = Math.round((i.amountUsd / total) * 1000) / 10;
          return (
            <li key={i.label}>
              <div className="flex justify-between gap-4 text-sm">
                <span className="text-[hsl(var(--lux-text)/0.85)]">{i.label}</span>
                <span className="tnum font-semibold">{formatMoney(i.amountUsd, currency, true)} · {pct}%</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/[0.05]">
                <div className="h-2 rounded-full" style={{ width: `${Math.max(1, pct)}%`, background: REVENUE }} />
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** What everything the business describes would cost, against this raise. */
export function FundingGap({ neededUsd, raisingUsd, items, currency, independent }: { neededUsd: number; raisingUsd: number; items: { item: string; costUsd: number }[]; currency: string; independent: boolean }) {
  const t = useT();
  if (!neededUsd) return null;
  const max = Math.max(neededUsd, raisingUsd, 1);
  const pct = Math.min(999, Math.round((raisingUsd / neededUsd) * 100));
  const short = pct < 80;
  const rows = [
    { label: t('Everything the business described needs'), value: neededUsd, color: 'hsl(var(--lux-muted))' },
    { label: t('This raise'), value: raisingUsd, color: REVENUE },
  ];
  return (
    <figure className={cn('space-y-3 rounded-2xl p-4', short ? 'bg-[#dc3c3d]/10 ring-1 ring-[#dc3c3d]/40' : 'bg-white/[0.03]')}>
      <figcaption className="text-sm font-semibold">
        {short
          ? t('This raise covers only about {pct}% of what the business needs', { pct })
          : pct < 100
            ? t('This raise covers about {pct}% of what the business needs', { pct })
            : t('This raise covers what the business needs')}
      </figcaption>
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between gap-4 text-sm">
            <span>{r.label}</span>
            <span className="tnum font-semibold">{formatMoney(r.value, currency, true)}</span>
          </div>
          <div className="mt-1.5 h-3 rounded-full bg-white/[0.05]">
            <div className="h-3 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </div>
        </div>
      ))}
      {items.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-[hsl(var(--lux-muted))]">{t('See the cost of each part')}</summary>
          <div className="mt-2"><Legend items={[...items].sort((a, b) => b.costUsd - a.costUsd).map((i) => ({ label: i.item, color: 'hsl(var(--lux-muted))', value: formatMoney(i.costUsd, currency, true) }))} /></div>
        </details>
      )}
      <p className="text-[0.7rem] text-[hsl(var(--lux-faint))]">
        {independent ? t("Estimated independently by 3JN Fund's AI risk analyst from live research.") : t('Estimated by the AI from live research when the raise was drafted.')}
      </p>
    </figure>
  );
}

/** How the business makes money, as a left-to-right workflow (top to bottom on phones). */
export function BusinessFlow({ steps }: { steps: RaiseVisuals['businessFlow'] }) {
  const t = useT();
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">{t('How the business makes money')}</figcaption>
      <ol className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-center">
        {steps.map((s, i) => (
          <Fragment key={s.step}>
            <li className="flex-1 rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10">
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ background: REVENUE }}>{i + 1}</span>
              <p className="mt-2 text-sm font-bold">{s.step}</p>
              {s.detail && <p className="mt-1 text-xs leading-relaxed text-[hsl(var(--lux-muted))]">{s.detail}</p>}
            </li>
            {i < steps.length - 1 && (
              <li aria-hidden className="flex justify-center text-[hsl(var(--lux-faint))]">
                <ArrowDown size={18} className="lg:hidden" />
                <ArrowRight size={18} className="hidden lg:block" />
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </figure>
  );
}

/** What the money does, when: a timeline in months after the raise closes. */
export function Milestones({ items }: { items: RaiseVisuals['milestones'] }) {
  const t = useT();
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">{t('What happens after the raise')}</figcaption>
      <ol className="relative ml-3 space-y-4 border-l border-[var(--viz-grid)] pl-6">
        {items.map((m, i) => (
          <li key={`${m.month}-${i}`} className="relative">
            <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full ring-4 ring-[hsl(var(--lux-ink))]" style={{ background: REVENUE }} aria-hidden />
            <p className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{m.month === 0 ? t('When the raise closes') : t('Month {n}', { n: m.month })}</p>
            <p className="text-sm">{m.what}</p>
          </li>
        ))}
      </ol>
    </figure>
  );
}
