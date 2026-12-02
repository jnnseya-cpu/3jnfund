'use client';

import { DEAL_TYPES } from '@3jn/shared/project-options';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Activity } from 'lucide-react';
import { DEAL_COLORS, Donut, Legend, ProgressBar, formatMoney } from '@/components/charts';
import type { MarketplaceStats } from '@3jn/shared/marketplace';
import { useI18n, useT } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

const slides = [
  { src: '/images/landing/hero-industry.jpg', position: 'center 40%' },
  { src: '/images/landing/hero-energy.jpg', position: 'center 55%' },
  { src: '/images/landing/hero-towers.jpg', position: 'center 30%' },
];
const SLIDE_MS = 7000;

function MarketPulse({ stats }: { stats: MarketplaceStats }) {
  const { t, lang } = useI18n();
  const numLocale = localeOf(lang);
  const pct = stats.totalTarget ? (stats.totalRaised / stats.totalTarget) * 100 : 0;
  const money = (v: number) => formatMoney(v, stats.currency, true);
  const deal = stats.byType.map((d) => ({ key: d.key, label: t(DEAL_TYPES.find((x) => x.value === d.key)?.short ?? d.label), value: d.raised, color: DEAL_COLORS[d.key] }));
  return (
    <div className="glass p-6 shadow-[0_40px_120px_-40px_rgba(124,92,255,0.6)] sm:p-7">
      <div className="flex items-center justify-between">
        <p className="eyebrow !text-[#3fae6c]">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3fae6c] opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#3fae6c]" />
          </span>
          {t('Live marketplace')}
        </p>
        <Activity size={16} className="text-[hsl(var(--lux-muted))]" />
      </div>

      <p className="mt-5 text-sm text-[hsl(var(--lux-muted))]">{t('Raised on open and funded deals')}</p>
      <p className="tnum font-display mt-1 text-5xl">{money(stats.totalRaised)}</p>
      <div className="mt-4">
        <ProgressBar pct={pct} color="var(--viz-3)" />
        <p className="tnum mt-2 text-xs text-[hsl(var(--lux-muted))]">
          {t('{pct}% of {target} combined target', { pct: Math.round(pct), target: money(stats.totalTarget) })}
        </p>
      </div>

      <div className="mt-6 flex items-center gap-6 border-t hairline pt-6">
        <Donut
          data={deal}
          size={124}
          thickness={14}
          label={t('Capital raised by deal type')}
          format={money}
          center={<span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('By deal type')}</span>}
        />
        <div className="flex-1">
          <Legend items={deal.map((d) => ({ label: d.label, color: d.color, value: money(d.value) }))} />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-3 border-t hairline pt-5 text-center">
        {[
          [t('Open deals'), stats.liveCount],
          [t('Investors'), stats.investorCount.toLocaleString(numLocale)],
          [t('Countries'), stats.countryCount],
        ].map(([k, v]) => (
          <div key={k as string}>
            <dd className="tnum text-2xl font-extrabold">{v}</dd>
            <dt className="mt-0.5 text-[0.7rem] font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{k}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function LuxHero({ stats }: { stats: MarketplaceStats | null }) {
  const t = useT();
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => clearInterval(timer);
  }, [reduce]);

  const ease = [0.22, 1, 0.36, 1] as const;
  const up = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1, ease, delay },
  });
  const hasData = !!stats && stats.liveCount + stats.fundedCount > 0;

  return (
    <section className="relative isolate overflow-hidden grain">
      <div className="absolute inset-0 -z-20">
        <AnimatePresence initial={false}>
          <motion.div key={index} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.8 }}>
            <Image src={slides[index].src} alt="" fill priority={index === 0} sizes="100vw" className="kenburns object-cover" style={{ objectPosition: slides[index].position }} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.82)] to-[hsl(var(--lux-ink)/0.45)]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-transparent to-[hsl(var(--lux-ink)/0.5)]" />
      <div className="absolute -left-40 top-20 -z-10 h-[520px] w-[520px] rounded-full bg-[#7c5cff]/25 blur-[140px]" />
      <div className="absolute -right-20 bottom-0 -z-10 h-[420px] w-[420px] rounded-full bg-[#00c2a8]/20 blur-[140px]" />

      <div className="mx-auto grid w-full max-w-7xl items-center gap-14 px-6 pb-20 pt-36 lg:grid-cols-[1.15fr_0.85fr] lg:px-10 lg:pb-28 lg:pt-44">
        <div>
          <motion.p className="eyebrow" {...up(0.1)}>{t('Crowdfunding platform · Equity · Revenue share · Worldwide')}</motion.p>
          <motion.h1 className="font-display mt-6 text-[3rem] leading-[0.95] sm:text-7xl lg:text-[5.4rem]" {...up(0.2)}>
            {t('Back it early.')}
            <span className="text-grad block">{t('Own it for real.')}</span>
          </motion.h1>
          <motion.p className="mt-8 max-w-xl text-lg leading-relaxed text-[hsl(var(--lux-text)/0.8)]" {...up(0.35)}>
            {t("Tomorrow's big names are raising today, all over the world. 3JN Fund is the crowdfunding platform where you own real shares or take a cut of the revenue in vetted businesses, each one risk-rated by an independent AI analyst. No gatekeepers. No millions needed. Just you, early.")}
          </motion.p>
          <motion.div className="mt-10 flex flex-col gap-3 sm:flex-row" {...up(0.5)}>
            <Link href="#opportunities" className="btn-gold justify-center">
              {t('Find your next deal')} <ArrowRight size={18} />
            </Link>
            <Link href="/signup?role=owner" className="btn-ghost justify-center">
              {t('Raise capital')}
            </Link>
          </motion.div>
          <motion.div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[hsl(var(--lux-text)/0.7)]" {...up(0.6)}>
            {['Every deal vetted', 'Every member ID-checked', 'Secure payments'].map((x) => (
              <span key={x} className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#3fae6c]" aria-hidden /> {t(x)}
              </span>
            ))}
          </motion.div>
        </div>

        {hasData && (
          <motion.div {...up(0.45)}>
            <MarketPulse stats={stats!} />
          </motion.div>
        )}
      </div>
    </section>
  );
}
