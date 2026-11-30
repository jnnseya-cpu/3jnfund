'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Reveal } from './reveal';
import { Wordmark } from './nav';
import type { Project } from '@/lib/types';
import { getPublicProjects } from '@/lib/api-frontend-services';

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function SectionHeading({
  eyebrow,
  title,
  intro,
  align = 'left',
}: {
  eyebrow: string;
  title: React.ReactNode;
  intro?: string;
  align?: 'left' | 'center';
}) {
  return (
    <Reveal className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="font-display mt-5 text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">{title}</h2>
      {intro && (
        <p className="mt-6 text-base leading-relaxed text-[hsl(var(--lux-muted))] sm:text-lg">{intro}</p>
      )}
    </Reveal>
  );
}

const container = 'mx-auto w-full max-w-7xl px-6 lg:px-10';

/* ------------------------------------------------------------------ */
/* Statement + principles                                              */
/* ------------------------------------------------------------------ */

const principles = [
  {
    n: 'I',
    title: 'Real ownership',
    body: 'You receive equity or shares in the business, set out in a signed investment agreement that is yours to keep.',
  },
  {
    n: 'II',
    title: 'Reviewed before listing',
    body: 'Every company passes identity checks and a review of its plan, financials and terms before it can raise.',
  },
  {
    n: 'III',
    title: 'Open to every investor',
    body: 'Start with an amount that suits you. Experienced and institutional investors can take larger allocations.',
  },
];

export function LuxStatement() {
  return (
    <section className="relative py-28 lg:py-40">
      <div className={container}>
        <Reveal>
          <p className="font-display max-w-5xl text-3xl !leading-[1.3] text-[hsl(var(--lux-text)/0.92)] sm:text-4xl lg:text-[3.25rem]">
            For decades, the best early-stage opportunities were kept within a small circle of insiders.{' '}
            <span className="italic text-[hsl(var(--lux-gold-soft))]">3JN Fund opens that door</span>, with proper
            diligence, clear documents and investor protections built in.
          </p>
        </Reveal>

        <div className="mt-20 grid gap-px overflow-hidden border hairline bg-[hsl(var(--lux-line))] md:grid-cols-3">
          {principles.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.12} className="bg-[hsl(var(--lux-ink))] p-8 lg:p-10">
              <span className="font-display text-xl text-[hsl(var(--lux-gold))]">{p.n}</span>
              <h3 className="font-display mt-6 text-3xl">{p.title}</h3>
              <p className="mt-4 leading-relaxed text-[hsl(var(--lux-muted))]">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Live opportunities (falls back gracefully when none are listed)     */
/* ------------------------------------------------------------------ */

function formatMoney(amount: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

function OpportunityCard({ project }: { project: Project }) {
  const target = project.fundingTarget || 0;
  const raised = project.raisedAmount || 0;
  const pct = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;
  return (
    <Link href={`/projects/${project.slug}`} className="group block">
      <div className="relative aspect-[4/3] overflow-hidden bg-[hsl(var(--lux-ink-3))]">
        {project.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={project.imageUrl}
            alt=""
            className="h-full w-full object-cover transition-transform duration-[1.4s] ease-out group-hover:scale-105"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink)/0.7)] to-transparent" />
        <span className="absolute left-4 top-4 border border-[hsl(var(--lux-text)/0.3)] px-3 py-1 text-[0.65rem] uppercase tracking-[0.2em] backdrop-blur">
          {project.type}
        </span>
      </div>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-[0.7rem] uppercase tracking-[0.2em] text-[hsl(var(--lux-faint))]">
            {[project.category, project.location].filter(Boolean).join(' · ')}
          </p>
          <h3 className="font-display mt-2 text-2xl leading-tight">{project.title}</h3>
        </div>
        <ArrowUpRight className="mt-1 shrink-0 text-[hsl(var(--lux-gold))] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" size={20} />
      </div>
      {project.shortSummary && (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{project.shortSummary}</p>
      )}
      <div className="mt-5 h-px w-full bg-[hsl(var(--lux-text)/0.12)]">
        <div className="h-px bg-[hsl(var(--lux-gold))]" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex justify-between text-xs text-[hsl(var(--lux-muted))]">
        <span>{formatMoney(raised, project.currency)} raised</span>
        <span>{pct}% of {formatMoney(target, project.currency)}</span>
      </div>
    </Link>
  );
}

export function LuxOpportunities() {
  const [projects, setProjects] = useState<Project[] | null>(null);

  useEffect(() => {
    let alive = true;
    getPublicProjects()
      .then((data) => {
        if (!alive) return;
        const live = Array.isArray(data) ? data.filter((p) => p.status === 'LIVE') : [];
        setProjects(live.slice(0, 3));
      })
      .catch(() => alive && setProjects([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!projects || projects.length === 0) return null;

  return (
    <section className="border-t hairline py-28 lg:py-36">
      <div className={container}>
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <SectionHeading eyebrow="Now raising" title="Current opportunities" />
          <Reveal>
            <Link href="/projects" className="btn-ghost">
              View all <ArrowRight size={16} />
            </Link>
          </Reveal>
        </div>
        <div className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
          {projects.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.1}>
              <OpportunityCard project={p} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sectors                                                             */
/* ------------------------------------------------------------------ */

const sectors = [
  { title: 'Agriculture', note: 'Farms, processing and food brands', src: '/images/landing/sector-agriculture.jpg', span: 'md:col-span-2 md:row-span-2' },
  { title: 'Renewable energy', note: 'Solar, wind and storage', src: '/images/landing/sector-energy.jpg', span: '' },
  { title: 'Real estate', note: 'Residential and commercial', src: '/images/landing/sector-realestate.jpg', span: '' },
  { title: 'Manufacturing', note: 'Factories and fabrication', src: '/images/landing/hero-industry.jpg', span: '' },
  { title: 'Trade & logistics', note: 'Ports, freight and distribution', src: '/images/landing/sector-industry.jpg', span: '' },
  { title: 'Retail & consumer', note: 'Shops, brands and services', src: '/images/landing/sector-retail.jpg', span: 'md:col-span-2' },
];

export function LuxSectors() {
  return (
    <section className="border-t hairline py-28 lg:py-36">
      <div className={container}>
        <SectionHeading
          eyebrow="Where capital goes to work"
          title={<>Businesses you can <span className="italic">see and touch.</span></>}
          intro="We focus on companies with real operations and real customers, from family farms scaling up to manufacturers entering new markets."
        />

        <div className="mt-16 grid auto-rows-[240px] gap-3 md:grid-cols-4 md:auto-rows-[260px]">
          {sectors.map((s, i) => (
            <Reveal key={s.title} delay={(i % 3) * 0.08} className={`relative overflow-hidden group ${s.span}`}>
              <Image
                src={s.src}
                alt=""
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover transition-transform duration-[1.6s] ease-out group-hover:scale-[1.06]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink)/0.92)] via-[hsl(var(--lux-ink)/0.25)] to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <h3 className="font-display text-2xl lg:text-3xl">{s.title}</h3>
                <p className="mt-1 text-sm text-[hsl(var(--lux-text)/0.7)]">{s.note}</p>
              </div>
            </Reveal>
          ))}
          <Reveal delay={0.16} className="flex flex-col justify-between border hairline bg-[hsl(var(--lux-ink-2))] p-8 md:col-span-2">
            <p className="font-display text-3xl leading-tight lg:text-4xl">
              Building something in another sector? <span className="italic text-[hsl(var(--lux-gold-soft))]">We would like to hear from you.</span>
            </p>
            <Link href="/signup" className="mt-6 inline-flex items-center gap-2 text-sm uppercase tracking-[0.14em] text-[hsl(var(--lux-gold))] hover:underline">
              Apply to raise <ArrowRight size={16} />
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* How it works                                                        */
/* ------------------------------------------------------------------ */

const steps = [
  { n: '01', title: 'Discover', body: 'Browse businesses by sector, country and stage. Every listing shows the pitch, the team and the terms on offer.' },
  { n: '02', title: 'Review', body: 'Read the financial forecasts, the use of funds and the risks. Ask the founders questions before you decide.' },
  { n: '03', title: 'Invest', body: 'Choose your amount and pay securely. Your holding and your signed documents appear in your portfolio.' },
  { n: '04', title: 'Follow along', body: 'Receive progress updates from the company and track how your portfolio develops over time.' },
];

export function LuxHowItWorks() {
  return (
    <section className="border-t hairline py-28 lg:py-36">
      <div className={`${container} grid gap-16 lg:grid-cols-12`}>
        <div className="lg:col-span-5">
          <SectionHeading
            eyebrow="How it works"
            title={<>Four steps from interest <span className="italic">to ownership.</span></>}
          />
          <Reveal delay={0.15} className="relative mt-12 hidden aspect-[4/5] overflow-hidden lg:block grain">
            <Image src="/images/landing/investor.jpg" alt="" fill sizes="40vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink)/0.6)] to-transparent" />
          </Reveal>
        </div>

        <ol className="lg:col-span-6 lg:col-start-7">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.08}>
              <li className="grid grid-cols-[4.5rem_1fr] gap-4 border-t hairline py-10 first:border-t-0 lg:first:pt-4">
                <span className="font-display text-4xl text-[hsl(var(--lux-gold))]">{s.n}</span>
                <div>
                  <h3 className="font-display text-3xl">{s.title}</h3>
                  <p className="mt-3 max-w-md leading-relaxed text-[hsl(var(--lux-muted))]">{s.body}</p>
                </div>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Two audiences                                                       */
/* ------------------------------------------------------------------ */

const investorTiers = [
  { title: 'Individuals', body: 'Begin with a modest amount and build a portfolio across several companies over time.' },
  { title: 'Experienced investors', body: 'Larger tickets, deeper financial detail and direct access to founders.' },
  { title: 'Institutions & funds', body: 'Significant allocations alongside the crowd, with full documentation.' },
];

const founderPoints = [
  { title: 'One raise, every kind of investor', body: 'Reach your own community and professional investors in a single round.' },
  { title: 'Your terms', body: 'Offer equity, a share of profits, or a combination of both.' },
  { title: 'Prepared properly', body: 'Built-in tools help you score your readiness, model your finances and shape your pitch.' },
];

function AudiencePanel({
  eyebrow,
  title,
  image,
  points,
  cta,
}: {
  eyebrow: string;
  title: React.ReactNode;
  image: string;
  points: { title: string; body: string }[];
  cta: { href: string; label: string };
}) {
  return (
    <Reveal className="group relative flex min-h-[640px] flex-col justify-end overflow-hidden grain">
      <Image src={image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover transition-transform duration-[2s] ease-out group-hover:scale-[1.04]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.82)] to-[hsl(var(--lux-ink)/0.4)]" />
      <div className="relative p-8 lg:p-12">
        <p className="eyebrow">{eyebrow}</p>
        <h3 className="font-display mt-4 text-4xl leading-tight lg:text-5xl">{title}</h3>
        <dl className="mt-8 space-y-5">
          {points.map((p) => (
            <div key={p.title} className="border-t hairline pt-5">
              <dt className="text-sm font-medium tracking-wide">{p.title}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.68)]">{p.body}</dd>
            </div>
          ))}
        </dl>
        <Link href={cta.href} className="btn-gold mt-10">
          {cta.label} <ArrowRight size={16} />
        </Link>
      </div>
    </Reveal>
  );
}

export function LuxAudiences() {
  return (
    <section className="border-t hairline py-28 lg:py-36">
      <div className={container}>
        <SectionHeading
          eyebrow="Built for both sides"
          title={<>From a first investment <span className="italic">to a full allocation.</span></>}
          align="center"
        />
        <div className="mt-16 grid gap-3 lg:grid-cols-2">
          <AudiencePanel
            eyebrow="For investors"
            title="Invest at the size that suits you."
            image="/images/landing/closing-city.jpg"
            points={investorTiers}
            cta={{ href: '/projects', label: 'Explore opportunities' }}
          />
          <AudiencePanel
            eyebrow="For founders"
            title="Raise from the people who believe in you."
            image="/images/landing/founder.jpg"
            points={founderPoints}
            cta={{ href: '/signup', label: 'Start your raise' }}
          />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Protection                                                          */
/* ------------------------------------------------------------------ */

const protections = [
  { title: 'Verified identities', body: 'Every investor and every founder completes identity verification before money moves.' },
  { title: 'Secure payments', body: 'Card and bank payments are processed by Stripe. We never store your card details.' },
  { title: 'Clear documents', body: 'Each investment comes with written terms you can download and keep.' },
  { title: 'Transparent fees', body: 'Our fees are published in full, so you know exactly what you pay and when.', href: '/fee-policy' },
];

export function LuxProtection() {
  return (
    <section className="border-t hairline bg-[hsl(var(--lux-ink-2))] py-28 lg:py-36">
      <div className={`${container} grid gap-16 lg:grid-cols-12`}>
        <div className="lg:col-span-4">
          <SectionHeading eyebrow="Trust" title={<>Built to protect <span className="italic">investors.</span></>} />
        </div>
        <div className="grid gap-x-12 gap-y-12 sm:grid-cols-2 lg:col-span-7 lg:col-start-6">
          {protections.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.08} className="border-t border-[hsl(var(--lux-gold)/0.35)] pt-6">
              <h3 className="font-display text-2xl">{p.title}</h3>
              <p className="mt-3 leading-relaxed text-[hsl(var(--lux-muted))]">{p.body}</p>
              {p.href && (
                <Link href={p.href} className="mt-4 inline-flex items-center gap-1 text-sm text-[hsl(var(--lux-gold))] hover:underline">
                  Read our fee policy <ArrowRight size={14} />
                </Link>
              )}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Risk warning (required for investment crowdfunding)                 */
/* ------------------------------------------------------------------ */

export function LuxRiskNotice() {
  return (
    <section className="border-t hairline py-16">
      <div className={container}>
        <Reveal className="grid gap-6 border hairline p-8 lg:grid-cols-12 lg:p-10">
          <p className="eyebrow !text-[hsl(var(--lux-text)/0.8)] lg:col-span-3">Risk warning</p>
          <div className="lg:col-span-9">
            <p className="leading-relaxed text-[hsl(var(--lux-muted))]">
              Investing in early-stage and private businesses involves risks, including illiquidity, lack of dividends,
              loss of investment and dilution. It should be done only as part of a diversified portfolio. Only invest
              money you can afford to lose.
            </p>
            <Link href="/risks" className="mt-4 inline-flex items-center gap-1 text-sm text-[hsl(var(--lux-gold))] hover:underline">
              Read the full risk warning <ArrowRight size={14} />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Closing                                                             */
/* ------------------------------------------------------------------ */

export function LuxClosing() {
  return (
    <section className="relative isolate overflow-hidden grain">
      <Image src="/images/landing/hero-towers.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover object-[center_35%]" />
      <div className="absolute inset-0 -z-10 bg-[hsl(var(--lux-ink)/0.72)]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[hsl(var(--lux-ink))] via-transparent to-[hsl(var(--lux-ink))]" />
      <div className={`${container} py-36 text-center lg:py-52`}>
        <Reveal>
          <p className="eyebrow">Join 3JN Fund</p>
          <h2 className="font-display mx-auto mt-6 max-w-4xl text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">
            The next great company is <span className="italic text-[hsl(var(--lux-gold-soft))]">raising today.</span>
          </h2>
          <div className="mt-12 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
            <Link href="/signup" className="btn-gold justify-center">
              Create your account <ArrowRight size={16} />
            </Link>
            <Link href="/how-it-works" className="btn-ghost justify-center">
              How it works
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Footer                                                              */
/* ------------------------------------------------------------------ */

const footerCols = [
  { title: 'Platform', links: [['Opportunities', '/projects'], ['How it works', '/how-it-works'], ['Raise capital', '/signup'], ['Pricing', '/pricing']] },
  { title: 'Company', links: [['About', '/about'], ['Learn', '/learn'], ['Journal', '/blog'], ['Contact', '/contact']] },
  { title: 'Legal', links: [['Terms', '/terms'], ['Privacy', '/privacy'], ['Fee policy', '/fee-policy'], ['Risk warning', '/risks']] },
];

export function LuxFooter() {
  return (
    <footer className="border-t hairline pt-20 pb-10">
      <div className={container}>
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Wordmark />
            <p className="mt-6 max-w-xs text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
              Equity and share crowdfunding for every investor, from individuals to institutions.
            </p>
          </div>
          {footerCols.map((c) => (
            <div key={c.title} className="lg:col-span-2">
              <p className="text-[0.68rem] uppercase tracking-[0.24em] text-[hsl(var(--lux-faint))]">{c.title}</p>
              <ul className="mt-5 space-y-3">
                {c.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-[hsl(var(--lux-text)/0.75)] transition-colors hover:text-[hsl(var(--lux-text))]">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-20 flex flex-col justify-between gap-4 border-t hairline pt-8 text-xs text-[hsl(var(--lux-faint))] sm:flex-row">
          <p>© {new Date().getFullYear()} 3JN Fund. All rights reserved.</p>
          <p>Capital at risk. Investments are illiquid and not guaranteed.</p>
        </div>
      </div>
    </footer>
  );
}
