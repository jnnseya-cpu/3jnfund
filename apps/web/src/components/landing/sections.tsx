'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, CreditCard, FileText, Receipt, Search, LineChart, Wallet, Bell, ShieldCheck, RotateCcw } from 'lucide-react';
import { Reveal } from './reveal';
import { Wordmark } from './nav';
import { BarList, DEAL_COLORS, Donut, Legend, StatTile, formatMoney } from '@/components/charts';
import type { MarketplaceStats } from '@3jn/shared/marketplace';
import { RISK_LEVELS, RISK_META } from '@/components/risk';
import { useT } from '@/lib/i18n';

const container = 'relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-10';

export function SectionHeading({ eyebrow, title, intro, align = 'left' }: { eyebrow: string; title: React.ReactNode; intro?: string; align?: 'left' | 'center' }) {
  return (
    <Reveal className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="font-display mt-4 text-4xl leading-[1.02] sm:text-5xl lg:text-6xl">{title}</h2>
      {intro && <p className="mt-5 text-lg leading-relaxed text-[hsl(var(--lux-muted))]">{intro}</p>}
    </Reveal>
  );
}

/* -------------------------------------------------------------------------- */
/* Market insights dashboard                                                   */
/* -------------------------------------------------------------------------- */

export function LuxInsights({ stats, onSector, selectedSector }: { stats: MarketplaceStats; onSector: (key: string) => void; selectedSector?: string }) {
  const t = useT();
  const money = (v: number) => formatMoney(v, stats.currency, true);
  const dealsByCount = stats.byType.map((d) => ({ key: d.key, label: t(d.label), value: d.count, color: DEAL_COLORS[d.key] }));
  const totalDeals = stats.liveCount + stats.fundedCount;
  const avgTicket = stats.investorCount ? stats.totalRaised / stats.investorCount : 0;
  const avgFunded = stats.totalTarget ? (stats.totalRaised / stats.totalTarget) * 100 : 0;

  return (
    <section className="glow relative border-t hairline py-24 lg:py-32">
      <div className={container}>
        <SectionHeading
          eyebrow={t('Market insights')}
          title={<>{t('Where the money')} <span className="text-grad">{t('is moving.')}</span></>}
          intro={t('Live figures from every open and funded deal on 3JN Fund. Tap a sector to filter the opportunities below.')}
        />

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Reveal><StatTile label={t('Total raised')} value={money(stats.totalRaised)} note={t('Across {n} deals', { n: totalDeals })} accent="var(--viz-1)" /></Reveal>
          <Reveal delay={0.05}><StatTile label={t('Fully funded')} value={stats.fundedCount} note={t('Deals that hit their target')} accent="var(--viz-6)" /></Reveal>
          <Reveal delay={0.1}><StatTile label={t('Average funded')} value={`${Math.round(avgFunded)}%`} note={t('Of target, across open deals')} accent="var(--viz-3)" /></Reveal>
          <Reveal delay={0.15}><StatTile label={t('Average investment')} value={formatMoney(avgTicket, stats.currency, avgTicket >= 10000)} note={t('Raised per investor')} accent="var(--viz-2)" /></Reveal>
        </div>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-12">
          <Reveal className="panel p-6 lg:col-span-7 lg:p-8">
            <div className="flex items-baseline justify-between">
              <h3 className="text-lg font-bold">{t('Capital raised by sector')}</h3>
              <span className="text-xs text-[hsl(var(--lux-muted))]">{t('Click to filter')}</span>
            </div>
            <div className="mt-6">
              <BarList
                data={stats.bySector.map((s) => ({ key: s.key, label: t(s.label), value: s.raised, count: s.count }))}
                format={money}
                sub={(d) => (d.count === 1 ? t('1 deal') : t('{n} deals', { n: d.count ?? 0 }))}
                color="var(--viz-1)"
                onSelect={(k) => onSector(selectedSector === k ? '' : k)}
                selected={selectedSector || undefined}
              />
            </div>
          </Reveal>

          <div className="grid gap-4 lg:col-span-5">
            <Reveal className="panel flex items-center gap-6 p-6 lg:p-8">
              <Donut
                data={dealsByCount}
                size={150}
                thickness={16}
                label={t('Number of deals by type')}
                format={(v) => t('{n} deals', { n: v })}
                center={<><span className="tnum text-3xl font-extrabold">{totalDeals}</span><span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('deals')}</span></>}
              />
              <div className="flex-1">
                <h3 className="mb-4 text-lg font-bold">{t('Deal mix')}</h3>
                <Legend items={dealsByCount.map((d) => ({ label: d.label, color: d.color, value: String(d.value) }))} />
              </div>
            </Reveal>
            {stats.byRisk.some((r) => r.count > 0) && (
              <Reveal className="panel p-6 lg:p-8">
                <h3 className="text-lg font-bold">{t('Deals by AI risk level')}</h3>
                <div className="mt-5 flex h-3 w-full gap-[3px] overflow-hidden rounded-full" role="img" aria-label={t('Number of deals at each risk level')}>
                  {RISK_LEVELS.map((k) => {
                    const n = stats.byRisk.find((r) => r.key === k)?.count ?? 0;
                    return n ? <div key={k} style={{ flex: n, background: RISK_META[k].color }} title={`${t(RISK_META[k].label)}: ${n}`} /> : null;
                  })}
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  {RISK_LEVELS.map((k) => {
                    const M = RISK_META[k];
                    return (
                      <li key={k} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2"><M.icon size={14} style={{ color: M.color }} aria-hidden />{t(M.label)}</span>
                        <span className="tnum font-bold">{stats.byRisk.find((r) => r.key === k)?.count ?? 0}</span>
                      </li>
                    );
                  })}
                </ul>
              </Reveal>
            )}
            <Reveal className="panel p-6 lg:p-8">
              <h3 className="text-lg font-bold">{t('Raised by company stage')}</h3>
              <div className="mt-5">
                <BarList
                  data={stats.byStage.map((s) => ({ key: s.key, label: t(s.label), value: s.raised, count: s.count }))}
                  format={money}
                  sub={(d) => (d.count === 1 ? t('1 deal') : t('{n} deals', { n: d.count ?? 0 }))}
                  color="var(--viz-7)"
                />
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* How it works                                                                */
/* -------------------------------------------------------------------------- */

const steps = [
  { icon: Search, color: 'var(--viz-1)', title: 'Discover', body: 'Filter by sector, country, stage, deal type and risk level. Every listing lays out the pitch, the team, the numbers and the terms.' },
  { icon: LineChart, color: 'var(--viz-3)', title: 'Review', body: 'Read the forecasts, the use of funds and an AI risk assessment researched live for that business and country. Questions? Ask AI, free, any time.' },
  { icon: Wallet, color: 'var(--viz-2)', title: 'Invest', body: 'Pick your amount and pay securely by card, or mobile money where available. Your holding and signed agreement land in your portfolio.' },
  { icon: Bell, color: 'var(--viz-5)', title: 'Track', body: 'Follow every holding and every revenue-share payment as it lands, live in your dashboard.' },
];

export function LuxHowItWorks() {
  const t = useT();
  return (
    <section className="relative border-t hairline py-24 lg:py-32">
      <div className={container}>
        <SectionHeading eyebrow={t('How it works')} title={<>{t('Discover. Back.')} <span className="text-grad">{t('Own.')}</span></>} align="center" />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.08} className="panel group relative overflow-hidden p-7">
              <span className="absolute -bottom-8 right-3 font-display text-[8rem] leading-none text-white/[0.05]" aria-hidden>{i + 1}</span>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: `color-mix(in srgb, ${s.color} 22%, transparent)`, color: s.color }}>
                <s.icon size={22} />
              </span>
              <h3 className="font-display mt-6 text-2xl">{t(s.title)}</h3>
              <p className="mt-3 leading-relaxed text-[hsl(var(--lux-muted))]">{t(s.body)}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Investors and founders                                                      */
/* -------------------------------------------------------------------------- */

function AudiencePanel({ eyebrow, title, image, points, cta, accent }: { eyebrow: string; title: string; image: string; points: { title: string; body: string }[]; cta: { href: string; label: string }; accent: string }) {
  const t = useT();
  return (
    <Reveal className="group relative flex min-h-[600px] flex-col justify-end overflow-hidden rounded-[28px] border hairline grain">
      <Image src={image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover transition-transform duration-[2s] ease-out group-hover:scale-[1.04]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.82)] to-[hsl(var(--lux-ink)/0.25)]" />
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: accent }} />
      <div className="relative p-8 lg:p-10">
        <p className="eyebrow" style={{ color: accent }}>{t(eyebrow)}</p>
        <h3 className="font-display mt-3 text-4xl leading-[1.02] lg:text-5xl">{t(title)}</h3>
        <dl className="mt-7 grid gap-4 sm:grid-cols-3">
          {points.map((p) => (
            <div key={p.title} className="rounded-2xl border hairline bg-black/30 p-4 backdrop-blur-sm">
              <dt className="text-sm font-bold">{t(p.title)}</dt>
              <dd className="mt-1 text-xs leading-relaxed text-[hsl(var(--lux-text)/0.7)]">{t(p.body)}</dd>
            </div>
          ))}
        </dl>
        <Link href={cta.href} className="btn-gold mt-8">{t(cta.label)} <ArrowRight size={18} /></Link>
      </div>
    </Reveal>
  );
}

export function LuxAudiences() {
  const t = useT();
  return (
    <section className="relative border-t hairline py-24 lg:py-32">
      <div className={container}>
        <SectionHeading eyebrow={t('For everyone')} title={<>{t('Small cheque.')} <span className="text-grad">{t('Serious ownership.')}</span></>} align="center" />
        <div className="mt-14 grid gap-4 lg:grid-cols-2">
          <AudiencePanel
            eyebrow="For investors"
            title="Don't just watch the next big thing. Own a piece."
            image="/images/landing/closing-city.jpg"
            accent="var(--viz-1)"
            points={[
              { title: 'Individuals', body: 'Start small, spread across several companies, and own what most people never get the chance to.' },
              { title: 'Experienced', body: 'Bigger tickets, full forecasts and risk ratings researched live for every deal.' },
              { title: 'Institutions', body: 'Meaningful allocations with complete, signed documentation.' },
            ]}
            cta={{ href: '#opportunities', label: 'Browse opportunities' }}
          />
          <AudiencePanel
            eyebrow="For founders"
            title="Turn your believers into backers."
            image="/images/landing/founder.jpg"
            accent="var(--viz-2)"
            points={[
              { title: 'One round', body: 'Your customers, your community and professional investors, all in one raise.' },
              { title: 'Your terms', body: 'Sell up to 49% equity, or share revenue up to a ceiling you set. Either way, you keep control.' },
              { title: 'AI that builds your raise', body: 'From idea or summary to a complete, risk-rated raise: plan, terms, forecasts and pitch, researched live for your market.' },
            ]}
            cta={{ href: '/signup?role=owner', label: 'Start your raise' }}
          />
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Protection + risk warning                                                   */
/* -------------------------------------------------------------------------- */

const protections = [
  { icon: BadgeCheck, color: 'var(--viz-6)', title: 'Verified identities', body: 'Every investor and founder passes identity checks before a single dollar moves.' },
  { icon: ShieldCheck, color: 'var(--viz-3)', title: 'Independent risk ratings', body: 'An AI analyst researches every deal live, from country and currency to competitors, and publishes its risk rating before the raise opens.' },
  { icon: RotateCcw, color: 'var(--viz-2)', title: 'Money back if it falls short', body: 'If a raise misses its goal, every investor is refunded in full: investment and fee.' },
  { icon: CreditCard, color: 'var(--viz-1)', title: 'Secure payments', body: 'Card payments run through Stripe. We never see or store your card number.' },
  { icon: ShieldCheck, color: 'var(--viz-5)', title: 'Protected accounts', body: 'Two-step sign-in, guarded logins and every payment confirmed directly with the provider.', href: '/security' },
  { icon: BadgeCheck, color: 'var(--viz-3)', title: 'People in charge', body: 'AI does the checking, but a person confirms every identity approval and every raise that goes live.' },
  { icon: FileText, color: 'var(--viz-7)', title: 'Signed agreements', body: 'Every investment comes with a signed agreement you can download and keep.' },
  { icon: Receipt, color: 'var(--viz-4)', title: 'Transparent fees', body: 'A 2% processing fee for investors plus the payment provider\'s fee, and a 5% success fee for founders. All shown before you pay.', href: '/fee-policy' },
];

export function LuxProtection() {
  const t = useT();
  return (
    <section className="relative border-t hairline py-24 lg:py-32">
      <div className={`${container} grid gap-12 lg:grid-cols-12`}>
        <div className="lg:col-span-4">
          <SectionHeading eyebrow={t('Trust')} title={<>{t('Bold deals.')} <span className="text-grad">{t('Zero shortcuts.')}</span></>} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {protections.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.06} className="panel p-6">
              <p.icon size={22} style={{ color: p.color }} />
              <h3 className="mt-4 text-lg font-bold">{t(p.title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{t(p.body)}</p>
              {p.href && (
                <Link href={p.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f] hover:underline">
                  {t(p.href === '/security' ? 'How we keep you safe' : 'Fee policy')} <ArrowRight size={14} />
                </Link>
              )}
            </Reveal>
          ))}
        </div>
      </div>
      <div className={`${container} mt-12`}>
        <Reveal className="rounded-2xl border border-[#d28e05]/40 bg-[#d28e05]/[0.06] p-6 lg:flex lg:items-start lg:gap-8 lg:p-8">
          <p className="eyebrow !text-[#f2b84b] shrink-0">{t('Risk warning')}</p>
          <div className="mt-3 lg:mt-0">
            <p className="leading-relaxed text-[hsl(var(--lux-text)/0.82)]">
              {t('Investing in early-stage and private businesses involves risks, including illiquidity, lack of dividends, loss of investment and dilution. It should be done only as part of a diversified portfolio. Only invest money you can afford to lose.')}
            </p>
            <Link href="/risks" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#f2b84b] hover:underline">
              {t('Read the full risk warning')} <ArrowRight size={14} />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Closing + footer                                                            */
/* -------------------------------------------------------------------------- */

export function LuxClosing() {
  const t = useT();
  return (
    <section className="relative isolate overflow-hidden border-t hairline grain">
      <Image src="/images/landing/hero-towers.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover object-[center_35%]" />
      <div className="absolute inset-0 -z-10 bg-[hsl(var(--lux-ink)/0.78)]" />
      <div className="absolute left-1/2 top-1/2 -z-10 h-[500px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7c5cff]/30 blur-[160px]" />
      <div className={`${container} py-32 text-center lg:py-44`}>
        <Reveal>
          <h2 className="font-display mx-auto max-w-4xl text-5xl leading-[0.98] sm:text-6xl lg:text-8xl">
            {t('Get in before')} <span className="text-grad">{t('everyone else does.')}</span>
          </h2>
          <div className="mt-12 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/signup" className="btn-gold justify-center">{t('Create your free account')} <ArrowRight size={18} /></Link>
            <Link href="#opportunities" className="btn-ghost justify-center">{t('See opportunities')}</Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const footerCols = [
  { title: 'Platform', links: [['Opportunities', '/projects'], ['How it works', '/how-it-works'], ['Raise capital', '/signup?role=owner'], ['Fees', '/fee-policy']] },
  { title: 'Company', links: [['About', '/about'], ['Learn', '/learn'], ['Journal', '/blog'], ['Security', '/security'], ['Contact', '/contact']] },
  { title: 'Legal', links: [['Terms', '/terms'], ['Privacy', '/privacy'], ['Risk warning', '/risks']] },
];

export function LuxFooter() {
  const t = useT();
  return (
    <footer className="relative border-t hairline pb-10 pt-20">
      <div className={container}>
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Wordmark />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
              {t('Own a piece of the businesses shaping tomorrow, worldwide. The equity and revenue-share crowdfunding platform for everyone.')}
            </p>
          </div>
          {footerCols.map((c) => (
            <div key={c.title} className="lg:col-span-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[hsl(var(--lux-faint))]">{t(c.title)}</p>
              <ul className="mt-5 space-y-3">
                {c.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-[hsl(var(--lux-text)/0.75)] transition-colors hover:text-white">{t(label)}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-col justify-between gap-4 border-t hairline pt-8 text-xs text-[hsl(var(--lux-faint))] sm:flex-row">
          <p>© {new Date().getFullYear()} 3JN Fund. {t('All rights reserved.')}</p>
          <p>{t('Capital at risk. Investments are illiquid and not guaranteed.')}</p>
        </div>
      </div>
    </footer>
  );
}
