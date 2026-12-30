import { siteUrl } from '@3jn/shared/site';
import { Approx } from '@/lib/currency';
import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd } from '@/components/seo/json-ld';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { ArrowLeft, Clock, Globe2, MapPin, Users } from 'lucide-react';
import { backendGet } from '@/lib/backend';
import { LuxNav } from '@/components/landing/nav';
import { LuxFooter } from '@/components/landing/sections';
import { Concierge } from '@/components/concierge';
import { InvestPanel } from '@/components/project/invest-panel';
import { ShareRaise } from '@/components/project/share-raise';
import { VisitBeacon } from '@/components/project/visit-beacon';
import { TranslationNotice } from '@/components/project/translation-notice';
import { ProjectVideo } from '@/components/project/video';
import { UseOfFundsChart, ForecastChart, FundingRing } from '@/components/project/project-charts';
import { ReadinessBadge, ReadinessPanel } from '@/components/readiness';
import { RiskBadge, RiskPanel } from '@/components/risk';
import { ProgressBar } from '@/components/charts';
import { DEAL_COLORS, formatMoney } from '@3jn/shared/format';
import { EQUITY_RULES, basisMeta, frequencyLabel, periodWord } from '@3jn/shared/deal-terms';
import { dealTypeLabel } from '@3jn/shared/project-options';
import { parseShares, parseYearSeries } from '@3jn/shared/parse-figures';
import { BusinessFlow, ForecastBars, FundingGap, FundsSplit, Milestones } from '@/components/project/raise-visuals';
import type { Project } from '@3jn/shared/types';
import { getLang, getT } from '@/lib/i18n-server';
import { localeOf } from '@3jn/shared/i18n';
import { localCountry } from '@3jn/shared/country-names';

export const dynamic = 'force-dynamic';
// Long enough for a raise's charts to be drawn in the background after the page is sent.
export const maxDuration = 300;

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ preview?: string; original?: string }> };

/** Drafts are returned only to their owner and staff, so the visitor's session is forwarded. */
/** In the reader's language (the AI translates a public raise once); `original` shows the founder's own text. */
async function load(slug: string, opts: { original?: boolean } = {}): Promise<Project | null> {
  const lang = await getLang();
  return backendGet<Project>(`/v1/projects/${encodeURIComponent(slug)}?lang=${lang}${opts.original ? '&original=1' : ''}`, { asVisitor: true });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const lang = await getLang();
  const project = await load((await params).slug).catch(() => null);
  if (!project) return { title: t('Project not found | 3JN Fund') };
  // AI-written search text (English) when the raise has it; otherwise built from the raise, in the visitor's language.
  const seo = lang === 'en' ? project.seo : null;
  const title = seo?.title || (project.type === 'Royalty'
    ? t('{title}: revenue-share investment opportunity | 3JN Fund', { title: project.title })
    : t('{title}: equity investment opportunity | 3JN Fund', { title: project.title }));
  const description = seo?.description || (project.shortSummary || t('Invest in {title} on 3JN Fund.', { title: project.title })).slice(0, 160);
  const url = `${siteUrl()}/projects/${project.slug}`;
  const isPublic = ['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) && !project.hidden;
  return {
    title,
    description,
    // A raise not yet approved is only visible to its founder (and staff), as a preview: never indexed.
    ...(isPublic ? {} : { robots: { index: false, follow: false } }),
    ...(seo?.keywords?.length ? { keywords: seo.keywords } : {}),
    alternates: { canonical: url },
    openGraph: { title: seo?.ogTitle || title, description: seo?.ogDescription || description, url, type: 'article', siteName: '3JN Fund' },
    twitter: { card: 'summary_large_image', title: seo?.ogTitle || title, description: seo?.ogDescription || description },
  };
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-24 p-6 lg:p-8">
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-relaxed text-[hsl(var(--lux-text)/0.86)]">
      {text.split(/\n{2,}/).map((para, i) => <p key={i} className="whitespace-pre-line">{para}</p>)}
    </div>
  );
}

/** The founder's forecast texts, one card each. */
function FinancialTexts({ project, t, hideRevenue }: { project: Project; t: Awaited<ReturnType<typeof getT>>; hideRevenue: boolean }) {
  const rows = [
    [t('Revenue forecast'), hideRevenue ? '' : project.revenueForecast],
    [t('Expenses'), project.expenseForecast],
    [t('Profit'), project.profitForecast],
    [t('Cash flow'), project.cashFlowForecast],
    [t('Break-even'), project.breakEvenAnalysis],
    [t('Investor returns'), project.investorReturnSimulation],
  ].filter(([, v]) => v);
  return (
    <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="rounded-2xl bg-white/[0.03] p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{k}</dt>
          <dd className="mt-1.5 whitespace-pre-line">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function ProjectPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const original = (await searchParams)?.original === '1';
  const project = await load(slug, { original });
  if (!project) {
    // A founder opening their preview while signed out (e.g. a link opened in a phone's in-app browser):
    // sign in first, then come straight back, instead of a bare "page not found".
    const preview = (await searchParams)?.preview === '1';
    if (preview && !(await cookies()).get('jn_session')) {
      redirect(`/login?next=${encodeURIComponent(`/projects/${slug}?preview=1`)}`);
    }
    notFound();
  }
  const t = await getT();
  const lang = await getLang();
  const locale = localeOf(lang);

  const cur = project.currency;
  const pct = project.fundingTarget ? (project.raisedAmount / project.fundingTarget) * 100 : 0;
  const color = DEAL_COLORS[project.type] ?? 'var(--viz-7)';
  const daysLeft = project.endDate ? Math.max(0, Math.ceil((new Date(project.endDate).getTime() - Date.now()) / 86400_000)) : null;
  const funds = parseShares(project.useOfFunds);
  const revenue = parseYearSeries(project.revenueForecast);
  // The charts and workflows saved with the raise, as numbers (US dollars); older raises fall back to the texts.
  const vis = project.visuals ?? null;
  const visYears = vis?.years.length ? vis.years : null;
  const check = project.risk?.fundingCheck;
  const gap = check?.neededUsd
    ? { neededUsd: check.neededUsd, raisingUsd: check.raisingUsd, items: check.needs, independent: true }
    : vis?.scope?.neededUsd
      ? { neededUsd: vis.scope.neededUsd, raisingUsd: project.fundingRequestAmount || project.fundingTarget, items: vis.scope.items, independent: false }
      : null;
  const royalty = project.type === 'Royalty';
  const terms: [string, string][] = [
    [t('Type of offer'), t(dealTypeLabel(project.type))],
    ...(royalty
      ? ([
          [t('Paid from'), t(basisMeta(project.royaltyPayoutBasis).label)],
          [t('Share of {basis} paid to investors', { basis: t(basisMeta(project.royaltyPayoutBasis).short) }), t('{pct}%', { pct: project.profitShareOffered })],
          ...(project.royaltyCommencementMonths ? ([[t('Payments start'), t('{n} months after funding', { n: project.royaltyCommencementMonths })]] as [string, string][]) : []),
          [t('Repaid until investors receive'), t('{cap}× what they put in', { cap: project.royaltyRepaymentCap })],
          [t('Longest term'), t('{n} months', { n: project.royaltyTermMonths })],
          [t('Payments'), t(frequencyLabel(project.royaltyPayoutFrequency))],
        ] as [string, string][])
      : ([
          [t('Equity offered to investors'), t('{pct}%', { pct: project.equityOffered })],
          [t('Founder keeps'), t('{pct}%', { pct: 100 - project.equityOffered })],
          [t('Most any one investor can own'), t('{pct}%', { pct: EQUITY_RULES.singleInvestorMaxPct })],
        ] as [string, string][])),
    [t('Target'), formatMoney(project.fundingTarget, cur)],
    ...(project.minimumFundingThreshold ? [[t('Minimum to succeed'), formatMoney(project.minimumFundingThreshold, cur)] as [string, string]] : []),
    [t('Minimum investment'), formatMoney(project.minimumInvestmentAmount || 0, cur)],
    ...(project.maximumInvestmentAmount ? [[t('Maximum investment'), formatMoney(project.maximumInvestmentAmount, cur)] as [string, string]] : []),
    [t('Stage'), project.investmentStage ? t(project.investmentStage) : t('Not stated')],
    ...(project.endDate ? [[t('Raise closes'), new Date(project.endDate).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })] as [string, string]] : []),
  ];

  // Structured data without invented ratings or reviews.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: project.title,
    description: project.shortSummary,
    ...(project.imageUrl ? { image: project.imageUrl } : {}),
    address: { '@type': 'PostalAddress', addressCountry: project.location },
  };

  return (
    <div className="lux min-h-screen">
      <JsonLd data={[jsonLd, breadcrumbLd([{ name: t('Opportunities'), path: '/projects' }, { name: project.title, path: `/projects/${project.slug}` }])]} />
      <LuxNav />
      {!['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) && (
        <div role="status" className="fixed inset-x-0 top-16 z-40 border-b border-[#d9c99f]/40 bg-[#d9c99f] px-4 py-2.5 text-center text-sm font-semibold text-[#0a0f1e]">
          {t('Preview: this is how investors will see your raise. Only you can see it until it is approved.')}
          {project.status === 'DRAFT' || project.status === 'REVISION_REQUESTED' ? ` ${t('Close this tab to keep editing.')}` : ` ${t('It is waiting for review.')}`}
        </div>
      )}
      {project.hidden && ['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) && (
        <div role="status" className="fixed inset-x-0 top-16 z-40 border-b border-white/20 bg-[#1b2234] px-4 py-2.5 text-center text-sm font-semibold">
          {t('Hidden from the public site by 3JN Fund. Only its founder, its investors and staff can open this page.')}
        </div>
      )}
      {/* Room for the preview banner, so it never covers the top of the page. */}
      {(!['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) || project.hidden) && <div aria-hidden className="h-20 sm:h-12" />}

      <header className="relative isolate overflow-hidden grain">
        {/* The founder's picture, loaded as is (like the marketplace card): uploads are served by this site, not an image CDN. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {project.imageUrl && <img src={project.imageUrl} alt="" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />}
        {/* Dark only where the text sits, so the picture stays visible at the top. */}
        <div className={project.imageUrl
          ? 'absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.6)] to-[hsl(var(--lux-ink)/0.1)]'
          : 'absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.75)] to-[hsl(var(--lux-ink)/0.45)]'} />
        <div className="mx-auto max-w-7xl px-6 pb-14 pt-32 lg:px-10 lg:pt-40">
          <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white"><ArrowLeft size={15} /> {t('All opportunities')}</Link>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-sm font-bold backdrop-blur"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{t(dealTypeLabel(project.type))}</span>
            {project.investmentStage && <span className="rounded-full bg-black/50 px-3 py-1.5 text-sm font-bold backdrop-blur">{t(project.investmentStage)}</span>}
            <RiskBadge risk={project.risk} size="md" />
            <ReadinessBadge score={project.aiReadinessScore} size="md" />
            {project.status === 'FUNDED' && <span className="rounded-full bg-[#0aac23] px-3 py-1.5 text-sm font-extrabold text-white">{t('Fully funded')}</span>}
            {['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) && !project.hidden && <ShareRaise slug={project.slug} title={project.title} compact className="sm:ml-auto" />}
            {['LIVE', 'FUNDED', 'CLOSED'].includes(project.status) && !project.hidden && <VisitBeacon slug={project.slug} />}
          </div>
          <TranslationNotice slug={project.slug} translation={project.translation} original={original} lang={lang} />
          <h1 className="font-display mt-5 max-w-4xl text-5xl leading-[0.98] sm:text-6xl lg:text-7xl">{project.title}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[hsl(var(--lux-text)/0.75)]">
            <span className="inline-flex items-center gap-1.5"><MapPin size={15} />{t('Based in {country}', { country: localCountry(project.location, lang) })}</span>
            <span className="inline-flex items-center gap-1.5">
              <Globe2 size={15} />
              {project.tradingMarkets?.includes('Worldwide')
                ? t('Sells worldwide')
                : t('Sells in {countries}', { countries: (project.tradingMarkets?.length ? project.tradingMarkets : [project.location]).map((c) => localCountry(c, lang)).join(', ') })}
            </span>
            <span>{t(project.category)}</span>
            <span>
              {project.founderCountry && project.founderCountry !== project.location
                ? t('Founded by {name}, based in {country}', { name: project.founderName || project.ownerName, country: localCountry(project.founderCountry, lang) })
                : t('Founded by {name}', { name: project.founderName || project.ownerName })}
            </span>
          </p>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{project.shortSummary}</p>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 pb-24 lg:grid-cols-[1fr_380px] lg:px-10">
        <div className="min-w-0 space-y-6">
          <section className="panel flex flex-col gap-6 p-6 sm:flex-row sm:items-center lg:p-8">
            <FundingRing pct={pct} color={color} />
            <div className="flex-1">
              <p className="tnum font-display text-4xl">{formatMoney(project.raisedAmount, cur)} <Approx usd={project.raisedAmount} className="font-sans text-sm tracking-normal" /></p>
              <p className="text-sm text-[hsl(var(--lux-muted))]">{t('raised of {amount} target', { amount: formatMoney(project.fundingTarget, cur) })} <Approx usd={project.fundingTarget} /></p>
              <div className="mt-4"><ProgressBar pct={pct} color={color} /></div>
              <dl className="tnum mt-5 grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Investors')}</dt><dd className="mt-0.5 flex items-center gap-1 text-lg font-extrabold"><Users size={15} />{project.investorCount.toLocaleString(locale)}</dd></div>
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Days left')}</dt><dd className="mt-0.5 flex items-center gap-1 text-lg font-extrabold"><Clock size={15} />{project.status === 'LIVE' && daysLeft !== null ? daysLeft : '—'}</dd></div>
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Still to raise')}</dt><dd className="mt-0.5 text-lg font-extrabold">{formatMoney(Math.max(0, project.fundingTarget - project.raisedAmount), cur, true)}</dd></div>
              </dl>
            </div>
          </section>

          <nav className="-mx-1 flex gap-2 overflow-x-auto px-1" aria-label={t('Sections')}>
            {[['about', 'About'], ['terms', 'Deal terms'], ['funds', 'Use of funds'], ['financials', 'Financials'], ['risk', 'Risk'], ['founder', 'Founder']].map(([id, l]) => (
              <a key={id} href={`#${id}`} className="chip">{t(l)}</a>
            ))}
          </nav>

          <Section id="about" title={t('About the business')}>
            {project.videoUrl && <div className="mb-6"><ProjectVideo url={project.videoUrl} title={project.title} /></div>}
            {vis && vis.businessFlow.length > 1 && <div className="mb-8"><BusinessFlow steps={vis.businessFlow} /></div>}
            <Prose text={project.fullDescription || project.campaignFullPitch || project.shortSummary} />
          </Section>

          <Section id="terms" title={t('Deal terms')}>
            <dl className="grid gap-x-8 sm:grid-cols-2">
              {terms.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b hairline py-3 text-sm">
                  <dt className="text-[hsl(var(--lux-muted))]">{k}</dt>
                  <dd className="tnum text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 rounded-2xl bg-white/[0.03] p-4 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.85)]">
              {royalty
                ? t("How it works: each {period}, {pct}% of the company's {basis} is shared between investors in proportion to what they put in. Payments stop once investors have received {cap}× their investment, or after {months} months, whichever comes first. The founder reports each period with evidence, an independent reviewer checks it, and only then are payments calculated. You do not own shares. If revenue is low, payments are low, and repayment is not guaranteed.", {
                    period: t(periodWord(project.royaltyPayoutFrequency)),
                    pct: project.profitShareOffered,
                    basis: t(basisMeta(project.royaltyPayoutBasis).label).toLowerCase(),
                    cap: project.royaltyRepaymentCap,
                    months: project.royaltyTermMonths,
                  })
                : t('How it works: you buy shares and own part of the company. The founder always keeps at least {founderMin}% and control, and no single investor can own more than {singleMax}%. Returns usually come only if the company is sold, lists, or pays dividends.', {
                    founderMin: EQUITY_RULES.founderMinPct,
                    singleMax: EQUITY_RULES.singleInvestorMaxPct,
                  })}
            </p>
            <p className="mt-4 text-xs text-[hsl(var(--lux-faint))]">{t("Investors pay a 2% processing fee and the card or mobile-money provider's fee on top of their investment. The 5% founder success fee is already included in the target.")}</p>
          </Section>

          {(funds || project.useOfFunds || vis?.useOfFunds.length || gap) && (
            <Section id="funds" title={t('How the money will be used')}>
              <div className="space-y-8">
                {vis?.useOfFunds.length ? (
                  <FundsSplit items={vis.useOfFunds} currency="USD" />
                ) : funds ? (
                  <UseOfFundsChart items={funds} total={project.fundingRequestAmount || project.fundingTarget} currency={cur} />
                ) : (
                  project.useOfFunds && <Prose text={project.useOfFunds} />
                )}
                {gap && <FundingGap {...gap} currency="USD" />}
                {vis && vis.milestones.length > 0 && <Milestones items={vis.milestones} />}
                {vis?.useOfFunds.length && project.useOfFunds ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-[hsl(var(--lux-muted))]">{t("Read the founder's notes")}</summary>
                    <div className="mt-3"><Prose text={project.useOfFunds} /></div>
                  </details>
                ) : null}
              </div>
            </Section>
          )}

          {(visYears || revenue || project.revenueForecast || project.profitForecast || project.breakEvenAnalysis) && (
            <Section id="financials" title={t('Financials')}>
              {visYears ? (
                <ForecastBars years={visYears} breakEvenMonth={vis?.breakEvenMonth ?? null} currency="USD" />
              ) : (
                revenue && <ForecastChart series={revenue} currency={cur} title={t('Revenue forecast')} />
              )}
              {visYears ? (
                <details className="mt-6 text-sm">
                  <summary className="cursor-pointer text-[hsl(var(--lux-muted))]">{t("Read the founder's detailed forecast")}</summary>
                  <FinancialTexts project={project} t={t} hideRevenue={false} />
                </details>
              ) : (
                <FinancialTexts project={project} t={t} hideRevenue={!!revenue} />
              )}
            </Section>
          )}

          <section id="risk" className="scroll-mt-24 space-y-4">
            <RiskPanel risk={project.risk} />
            <ReadinessPanel score={project.aiReadinessScore} readiness={project.readiness} />
            {project.campaignRiskNote && (
              <div className="panel p-6">
                <h3 className="font-bold">{t("The founder's risk statement")}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.85)]">{project.campaignRiskNote}</p>
              </div>
            )}
          </section>

          <Section id="founder" title={t('The founder')}>
            <p className="text-lg font-bold">{project.founderName || project.ownerName}</p>
            {project.founderProfile && <div className="mt-2"><Prose text={project.founderProfile} /></div>}
            {project.investorFaq && (
              <div className="mt-6 border-t hairline pt-5">
                <h3 className="font-bold">{t('Questions and answers')}</h3>
                <div className="mt-2"><Prose text={project.investorFaq} /></div>
              </div>
            )}
          </Section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <InvestPanel project={project} />
          <p className="mt-4 px-2 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">
            {t('Capital at risk. Investing in early-stage businesses involves risks including loss of investment, illiquidity, lack of dividends and dilution.')} <Link href="/risks" className="underline">{t('Read the risk warning')}</Link>.
          </p>
        </aside>
      </main>

      <LuxFooter />
      <Concierge />
    </div>
  );
}
