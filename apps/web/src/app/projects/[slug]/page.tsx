import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { ArrowLeft, Clock, MapPin, Users } from 'lucide-react';
import { getDb, schema } from '@3jn/backend/db';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { latestRisks } from '@3jn/backend/risk';
import { LuxNav } from '@/components/landing/nav';
import { LuxFooter } from '@/components/landing/sections';
import { Concierge } from '@/components/concierge';
import { InvestPanel } from '@/components/project/invest-panel';
import { ProjectVideo } from '@/components/project/video';
import { UseOfFundsChart, ForecastChart, FundingRing } from '@/components/project/project-charts';
import { RiskBadge, RiskPanel } from '@/components/risk';
import { ProgressBar } from '@/components/charts';
import { DEAL_COLORS, formatMoney } from '@3jn/shared/format';
import { EQUITY_RULES, basisMeta, frequencyLabel, periodWord } from '@3jn/shared/deal-terms';
import { dealTypeLabel } from '@3jn/shared/project-options';
import { parseShares, parseYearSeries } from '@3jn/shared/parse-figures';
import type { Project } from '@3jn/shared/types';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string): Promise<Project | null> {
  const p = schema.projects;
  const [row] = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(eq(p.slug, slug))
    .limit(1);
  if (!row) return null;
  if (!['LIVE', 'FUNDED', 'CLOSED'].includes(row.project.status)) {
    const user = await getCurrentUser();
    if (!user || (user.id !== row.project.ownerId && !isStaff(user))) return null;
  }
  const risk = (await latestRisks([row.project.id], true)).get(row.project.id);
  return { ...(toPublicProject(row.project, row.ownerName) as unknown as Project), risk };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await load((await params).slug).catch(() => null);
  if (!project) return { title: 'Project not found | 3JN Fund' };
  const deal = project.type === 'Royalty' ? 'revenue-share' : 'equity';
  const title = `${project.title}: ${deal} investment opportunity | 3JN Fund`;
  const description = (project.shortSummary || `Invest in ${project.title} on 3JN Fund.`).slice(0, 160);
  const url = `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/projects/${project.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'article', ...(project.imageUrl ? { images: [{ url: project.imageUrl }] } : {}) },
    twitter: { card: 'summary_large_image', title, description },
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

export default async function ProjectPage({ params }: Props) {
  const project = await load((await params).slug);
  if (!project) notFound();

  const cur = project.currency;
  const pct = project.fundingTarget ? (project.raisedAmount / project.fundingTarget) * 100 : 0;
  const color = DEAL_COLORS[project.type] ?? 'var(--viz-7)';
  const daysLeft = project.endDate ? Math.max(0, Math.ceil((new Date(project.endDate).getTime() - Date.now()) / 86400_000)) : null;
  const funds = parseShares(project.useOfFunds);
  const revenue = parseYearSeries(project.revenueForecast);
  const royalty = project.type === 'Royalty';
  const terms: [string, string][] = [
    ['Type of offer', dealTypeLabel(project.type)],
    ...(royalty
      ? ([
          ['Paid from', basisMeta(project.royaltyPayoutBasis).label],
          [`Share of ${basisMeta(project.royaltyPayoutBasis).short} paid to investors`, `${project.profitShareOffered}%`],
          ...(project.royaltyCommencementMonths ? ([['Payments start', `${project.royaltyCommencementMonths} months after funding`]] as [string, string][]) : []),
          ['Repaid until investors receive', `${project.royaltyRepaymentCap}× what they put in`],
          ['Longest term', `${project.royaltyTermMonths} months`],
          ['Payments', frequencyLabel(project.royaltyPayoutFrequency)],
        ] as [string, string][])
      : ([
          ['Equity offered to investors', `${project.equityOffered}%`],
          ['Founder keeps', `${100 - project.equityOffered}%`],
          ['Most any one investor can own', `${EQUITY_RULES.singleInvestorMaxPct}%`],
        ] as [string, string][])),
    ['Target', formatMoney(project.fundingTarget, cur)],
    ...(project.minimumFundingThreshold ? [['Minimum to succeed', formatMoney(project.minimumFundingThreshold, cur)] as [string, string]] : []),
    ['Minimum investment', formatMoney(project.minimumInvestmentAmount || 0, cur)],
    ...(project.maximumInvestmentAmount ? [['Maximum investment', formatMoney(project.maximumInvestmentAmount, cur)] as [string, string]] : []),
    ['Stage', project.investmentStage || 'Not stated'],
    ...(project.endDate ? [['Raise closes', new Date(project.endDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })] as [string, string]] : []),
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <LuxNav />

      <header className="relative isolate overflow-hidden grain">
        {project.imageUrl && <Image src={project.imageUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.75)] to-[hsl(var(--lux-ink)/0.45)]" />
        <div className="mx-auto max-w-7xl px-6 pb-14 pt-32 lg:px-10 lg:pt-40">
          <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white"><ArrowLeft size={15} /> All opportunities</Link>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-sm font-bold backdrop-blur"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{dealTypeLabel(project.type)}</span>
            {project.investmentStage && <span className="rounded-full bg-black/50 px-3 py-1.5 text-sm font-bold backdrop-blur">{project.investmentStage}</span>}
            <RiskBadge risk={project.risk} size="md" />
            {project.status === 'FUNDED' && <span className="rounded-full bg-[#0aac23] px-3 py-1.5 text-sm font-extrabold text-white">Fully funded</span>}
          </div>
          <h1 className="font-display mt-5 max-w-4xl text-5xl leading-[0.98] sm:text-6xl lg:text-7xl">{project.title}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[hsl(var(--lux-text)/0.75)]">
            <span className="inline-flex items-center gap-1.5"><MapPin size={15} />{project.location}</span>
            <span>{project.category}</span>
            <span>Founded by {project.founderName || project.ownerName}</span>
          </p>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{project.shortSummary}</p>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 pb-24 lg:grid-cols-[1fr_380px] lg:px-10">
        <div className="min-w-0 space-y-6">
          <section className="panel flex flex-col gap-6 p-6 sm:flex-row sm:items-center lg:p-8">
            <FundingRing pct={pct} color={color} />
            <div className="flex-1">
              <p className="tnum font-display text-4xl">{formatMoney(project.raisedAmount, cur)}</p>
              <p className="text-sm text-[hsl(var(--lux-muted))]">raised of {formatMoney(project.fundingTarget, cur)} target</p>
              <div className="mt-4"><ProgressBar pct={pct} color={color} /></div>
              <dl className="tnum mt-5 grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Investors</dt><dd className="mt-0.5 flex items-center gap-1 text-lg font-extrabold"><Users size={15} />{project.investorCount.toLocaleString('en-GB')}</dd></div>
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Days left</dt><dd className="mt-0.5 flex items-center gap-1 text-lg font-extrabold"><Clock size={15} />{project.status === 'LIVE' && daysLeft !== null ? daysLeft : '—'}</dd></div>
                <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Still to raise</dt><dd className="mt-0.5 text-lg font-extrabold">{formatMoney(Math.max(0, project.fundingTarget - project.raisedAmount), cur, true)}</dd></div>
              </dl>
            </div>
          </section>

          <nav className="-mx-1 flex gap-2 overflow-x-auto px-1" aria-label="Sections">
            {[['about', 'About'], ['terms', 'Deal terms'], ['funds', 'Use of funds'], ['financials', 'Financials'], ['risk', 'Risk'], ['founder', 'Founder']].map(([id, l]) => (
              <a key={id} href={`#${id}`} className="chip">{l}</a>
            ))}
          </nav>

          <Section id="about" title="About the business">
            {project.videoUrl && <div className="mb-6"><ProjectVideo url={project.videoUrl} title={project.title} /></div>}
            <Prose text={project.fullDescription || project.campaignFullPitch || project.shortSummary} />
          </Section>

          <Section id="terms" title="Deal terms">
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
                ? `How it works: each ${periodWord(project.royaltyPayoutFrequency)}, ${project.profitShareOffered}% of the company's ${basisMeta(project.royaltyPayoutBasis).label.toLowerCase()} is shared between investors in proportion to what they put in. Payments stop once investors have received ${project.royaltyRepaymentCap}× their investment, or after ${project.royaltyTermMonths} months, whichever comes first. The founder reports each period with evidence, an independent reviewer checks it, and only then are payments calculated. You do not own shares. If revenue is low, payments are low, and repayment is not guaranteed.`
                : `How it works: you buy shares and own part of the company. The founder always keeps at least ${EQUITY_RULES.founderMinPct}% and control, and no single investor can own more than ${EQUITY_RULES.singleInvestorMaxPct}%. Returns usually come only if the company is sold, lists, or pays dividends.`}
            </p>
            <p className="mt-4 text-xs text-[hsl(var(--lux-faint))]">Investors pay a 2% processing fee on top of their investment. The 5% founder success fee is already included in the target.</p>
          </Section>

          {(funds || project.useOfFunds) && (
            <Section id="funds" title="How the money will be used">
              {funds ? <UseOfFundsChart items={funds} total={project.fundingRequestAmount || project.fundingTarget} currency={cur} /> : <Prose text={project.useOfFunds} />}
            </Section>
          )}

          {(revenue || project.revenueForecast || project.profitForecast || project.breakEvenAnalysis) && (
            <Section id="financials" title="Financials">
              {revenue && <ForecastChart series={revenue} currency={cur} title="Revenue forecast" />}
              <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                {[['Revenue forecast', revenue ? '' : project.revenueForecast], ['Expenses', project.expenseForecast], ['Profit', project.profitForecast], ['Cash flow', project.cashFlowForecast], ['Break-even', project.breakEvenAnalysis], ['Investor returns', project.investorReturnSimulation]]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-white/[0.03] p-4">
                      <dt className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{k}</dt>
                      <dd className="mt-1.5 whitespace-pre-line">{v}</dd>
                    </div>
                  ))}
              </dl>
            </Section>
          )}

          <section id="risk" className="scroll-mt-24 space-y-4">
            <RiskPanel risk={project.risk} />
            {project.campaignRiskNote && (
              <div className="panel p-6">
                <h3 className="font-bold">The founder&apos;s risk statement</h3>
                <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.85)]">{project.campaignRiskNote}</p>
              </div>
            )}
          </section>

          <Section id="founder" title="The founder">
            <p className="text-lg font-bold">{project.founderName || project.ownerName}</p>
            {project.founderProfile && <div className="mt-2"><Prose text={project.founderProfile} /></div>}
            {project.investorFaq && (
              <div className="mt-6 border-t hairline pt-5">
                <h3 className="font-bold">Questions and answers</h3>
                <div className="mt-2"><Prose text={project.investorFaq} /></div>
              </div>
            )}
          </Section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <InvestPanel project={project} />
          <p className="mt-4 px-2 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">
            Capital at risk. Investing in early-stage businesses involves risks including loss of investment, illiquidity, lack of dividends and dilution. <Link href="/risks" className="underline">Read the risk warning</Link>.
          </p>
        </aside>
      </main>

      <LuxFooter />
      <Concierge />
    </div>
  );
}
