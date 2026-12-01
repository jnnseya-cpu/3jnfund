/**
 * DEVELOPMENT ONLY: fills the database with sample founders, investors and
 * projects so the marketplace and dashboards can be built and tested.
 * Sample deals must never appear on a live site, so this refuses to run when
 * NODE_ENV=production or when DATABASE_URL does not look local, unless
 * --i-know-this-is-not-production is passed.
 *
 *   npm run db:seed
 */
import '../src/load-env';
import { addMonths, allocatePeriod, periodBounds } from '@3jn/shared/royalty-math';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, inArray, like } from 'drizzle-orm';
import { Pool } from 'pg';
import * as schema from '@3jn/backend/db/schema';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;
async function hash(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

const url = process.env.DATABASE_URL ?? '';
const force = process.argv.includes('--i-know-this-is-not-production');
if (!force && (process.env.NODE_ENV === 'production' || !/localhost|127\.0\.0\.1/.test(url))) {
  console.error('Refusing to seed: this is sample data for local development only.');
  process.exit(1);
}

export const DEMO_PASSWORD = 'Demo-pass-2026';
const DEMO_DOMAIN = 'demo.3jnfund.local';

type Seed = {
  slug: string;
  title: string;
  category: string;
  location: string;
  stage: string;
  type: 'Equity' | 'Royalty';
  request: number;
  raisedPct: number;
  investors: number;
  equity: number;
  profitShare: number;
  min: number;
  daysLeft: number;
  image: string;
  summary: string;
  founder: string;
  status?: 'LIVE' | 'FUNDED';
};

const PROJECTS: Seed[] = [
  { slug: 'kivu-highlands-coffee', title: 'Kivu Highlands Coffee', category: 'Agriculture & AgriTech', location: 'Congo, Democratic Republic of the', stage: 'Growth', type: 'Equity', request: 240000, raisedPct: 0.68, investors: 214, equity: 18, profitShare: 0, min: 100, daysLeft: 23, image: 'coffee', founder: 'Amani Mbuyi', summary: 'Specialty-grade arabica from 1,200 smallholder farms around Lake Kivu, roasted and exported under our own brand.' },
  { slug: 'sahel-solar-microgrids', title: 'Sahel Solar Microgrids', category: 'Renewable Energy', location: 'Nigeria', stage: 'Early growth', type: 'Royalty', request: 480000, raisedPct: 0.62, investors: 391, equity: 0, profitShare: 6, min: 250, daysLeft: 41, image: 'solar', founder: 'Ifeoma Okafor', summary: 'Pay-as-you-go solar microgrids bringing reliable power to 40 rural market towns.' },
  { slug: 'lakeside-affordable-homes', title: 'Lakeside Affordable Homes', category: 'Affordable Housing', location: 'Kenya', stage: 'Established', type: 'Equity', request: 1150000, raisedPct: 0.36, investors: 158, equity: 22, profitShare: 0, min: 500, daysLeft: 52, image: 'housing', founder: 'David Kamau', summary: '320 energy-efficient homes for first-time buyers in Kisumu, with rent-to-own financing.' },
  { slug: 'freshcrate-grocery', title: 'FreshCrate Grocery Delivery', category: 'Retail & E-commerce', location: 'Ghana', stage: 'Seed', type: 'Royalty', request: 140000, raisedPct: 0.81, investors: 302, equity: 0, profitShare: 8, min: 50, daysLeft: 9, image: 'grocery', founder: 'Akosua Mensah', summary: 'Same-day grocery delivery in Accra and Kumasi, sourcing direct from local farms.' },
  { slug: 'atlas-wind-partners', title: 'Atlas Wind Partners', category: 'Renewable Energy', location: 'Morocco', stage: 'Growth', type: 'Equity', request: 760000, raisedPct: 0.14, investors: 47, equity: 15, profitShare: 0, min: 1000, daysLeft: 58, image: 'wind', founder: 'Youssef Amrani', summary: 'A 12 MW community wind farm on the Atlantic coast, selling power under a 20-year contract.' },
  { slug: 'harvest-valley-vineyards', title: 'Harvest Valley Vineyards', category: 'Food & Beverage', location: 'South Africa', stage: 'Established', type: 'Royalty', request: 285000, raisedPct: 0.85, investors: 266, equity: 0, profitShare: 10, min: 100, daysLeft: 14, image: 'vineyard', founder: 'Thandiwe Nkosi', summary: 'Expanding a family estate in Stellenbosch with a new cellar and direct-to-consumer exports.' },
  { slug: 'kinshasa-precision-fabrication', title: 'Kinshasa Precision Fabrication', category: 'Manufacturing', location: 'Congo, Democratic Republic of the', stage: 'Early growth', type: 'Equity', request: 380000, raisedPct: 0.45, investors: 133, equity: 20, profitShare: 0, min: 250, daysLeft: 30, image: 'fabrication', founder: 'Patrick Ilunga', summary: 'Steel fabrication for mining and construction, replacing imported parts with local production.' },
  { slug: 'golden-grain-mills', title: 'Golden Grain Mills', category: 'Agriculture & AgriTech', location: 'Tanzania', stage: 'Growth', type: 'Equity', request: 330000, raisedPct: 0.91, investors: 418, equity: 10, profitShare: 0, min: 100, daysLeft: 6, image: 'grain', founder: 'Neema Mushi', summary: 'A second milling line to double flour output for bakeries across East Africa.' },
  { slug: 'coastline-logistics-hub', title: 'Coastline Logistics Hub', category: 'Logistics & Supply Chain', location: 'Senegal', stage: 'Growth', type: 'Equity', request: 860000, raisedPct: 0.58, investors: 205, equity: 17, profitShare: 0, min: 500, daysLeft: 37, image: 'logistics', founder: 'Moussa Diop', summary: 'Bonded warehousing and last-mile trucking beside the Port of Dakar.' },
  { slug: 'market-square-studio', title: 'Market Square Salon & Studio', category: 'Retail & Consumer Services', location: 'United Kingdom', stage: 'Seed', type: 'Royalty', request: 75000, raisedPct: 0.42, investors: 88, equity: 0, profitShare: 7, min: 50, daysLeft: 27, image: 'salon', founder: 'Grace Adebayo', summary: 'A second salon and creative studio in Manchester, booked out six weeks ahead.' },
  { slug: 'gridlink-power-services', title: 'GridLink Power Services', category: 'Energy Infrastructure', location: 'Zambia', stage: 'Pre-seed', type: 'Equity', request: 110000, raisedPct: 0.16, investors: 29, equity: 25, profitShare: 0, min: 100, daysLeft: 45, image: 'powerlines', founder: 'Chanda Mwale', summary: 'Maintenance crews and drones for power-line inspection across the Copperbelt.' },
  { slug: 'bloom-fresh-produce', title: 'Bloom Fresh Produce', category: 'Agriculture & AgriTech', location: 'Uganda', stage: 'Seed', type: 'Royalty', request: 190000, raisedPct: 0.47, investors: 176, equity: 0, profitShare: 9, min: 50, daysLeft: 33, image: 'produce', founder: 'Sarah Nakato', summary: 'Greenhouse vegetables for hotels and supermarkets, grown year-round with drip irrigation.' },
  { slug: 'city-fresh-market', title: 'City Fresh Market', category: 'Retail & E-commerce', location: 'Rwanda', stage: 'Established', type: 'Equity', request: 210000, raisedPct: 1, investors: 503, equity: 14, profitShare: 0, min: 50, daysLeft: 0, image: 'market', founder: 'Eric Habimana', summary: 'A covered fresh-food market in Kigali with 140 stalls. Fully funded.', status: 'FUNDED' },
  { slug: 'roastery-and-cafe-collective', title: 'Roastery & Café Collective', category: 'Food & Beverage', location: 'Ethiopia', stage: 'Early growth', type: 'Royalty', request: 160000, raisedPct: 0.29, investors: 97, equity: 0, profitShare: 5, min: 50, daysLeft: 48, image: 'cafe', founder: 'Liya Tesfaye', summary: 'Three cafés and a roastery in Addis Ababa, serving beans from our own cooperative.' },
];

async function main() {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const pw = await hash(DEMO_PASSWORD);

  // Start fresh: remove earlier demo data (demo users and everything they own).
  const demoUsers = await db.select({ id: schema.users.id }).from(schema.users).where(like(schema.users.email, `%@${DEMO_DOMAIN}`));
  const ids = demoUsers.map((u) => u.id);
  if (ids.length) {
    const projIds = (await db.select({ id: schema.projects.id }).from(schema.projects).where(inArray(schema.projects.ownerId, ids))).map((p) => p.id);
    if (projIds.length) await db.delete(schema.investments).where(inArray(schema.investments.projectId, projIds));
    if (projIds.length) await db.delete(schema.riskAssessments).where(inArray(schema.riskAssessments.projectId, projIds));
    if (projIds.length) await db.delete(schema.payouts).where(inArray(schema.payouts.projectId, projIds));
    if (projIds.length) await db.delete(schema.royaltyEntitlements).where(inArray(schema.royaltyEntitlements.projectId, projIds));
    if (projIds.length) await db.delete(schema.royaltyPeriods).where(inArray(schema.royaltyPeriods.projectId, projIds));
    await db.delete(schema.investments).where(inArray(schema.investments.investorId, ids));
    if (projIds.length) await db.delete(schema.projects).where(inArray(schema.projects.id, projIds));
    await db.delete(schema.users).where(inArray(schema.users.id, ids));
  }

  const mkUser = async (email: string, name: string, role: schema.UserRow['role'], country: string) => {
    const [u] = await db
      .insert(schema.users)
      .values({ email: `${email}@${DEMO_DOMAIN}`, passwordHash: pw, name, role, country, kycStatus: 'APPROVED', profileStatus: 'COMPLETE', acuPromoBalance: 100, acuPaidBalance: 900 })
      .returning();
    return u;
  };

  const investor = await mkUser('investor', 'Jordan Ellis', 'INVESTOR', 'United Kingdom');
  const founderUser = await mkUser('founder', 'Amani Mbuyi', 'PROJECT_OWNER', 'Congo, Democratic Republic of the');
  await mkUser('admin', 'Demo Admin', 'SUPER_ADMIN', 'United Kingdom');
  await mkUser('compliance', 'Demo Compliance', 'COMPLIANCE_OFFICER', 'United Kingdom');

  const now = Date.now();
  const created: { id: string; seed: Seed; target: number }[] = [];
  for (const [i, s] of PROJECTS.entries()) {
    const owner = i === 0 ? founderUser : await mkUser(`founder-${s.slug}`, s.founder, 'PROJECT_OWNER', s.location);
    const target = s.request + Math.round(s.request * 0.05);
    const raised = Math.round(target * s.raisedPct);
    const launched = new Date(now - (60 - s.daysLeft) * 86400_000);
    const [p] = await db
      .insert(schema.projects)
      .values({
        ownerId: owner.id,
        status: s.status ?? 'LIVE',
        slug: s.slug,
        title: s.title,
        category: s.category,
        location: s.location,
        investmentStage: s.stage,
        type: s.type,
        currency: 'USD',
        shortSummary: s.summary,
        fullDescription: `${s.summary}\n\nThis is a sample listing created for local development. It is not a real investment offer.`,
        founderName: s.founder,
        founderProfile: `${s.founder} founded ${s.title}.`,
        imageUrl: `/images/projects/${s.image}.jpg`,
        imageHint: s.image,
        fundingRequestAmount: s.request,
        fundingTarget: target,
        platformSuccessFee: 5,
        minimumInvestmentAmount: s.min,
        maximumInvestmentAmount: Math.round(target * 0.2),
        campaignDurationDays: 60,
        founderOwnershipRetained: 100 - Math.max(s.equity, 0),
        investorEquityPool: s.equity,
        equityOffered: s.equity,
        profitShareOffered: s.profitShare,
        royaltyRepaymentCap: s.type === 'Royalty' ? 1.6 : 1.5,
        royaltyTermMonths: s.type === 'Royalty' ? 60 : 0,
        royaltyPayoutFrequency: 'QUARTERLY',
        useOfFunds: 'Equipment 45%, working capital 30%, hiring 15%, marketing 10%.',
        revenueForecast: 'Year 1: $420k · Year 2: $780k · Year 3: $1.3m',
        campaignHeadline: s.title,
        campaignShortPitch: s.summary,
        campaignRiskNote: 'Early-stage investments are risky and illiquid. You may lose all of your investment.',
        founderDeclaration: true,
        riskDisclosureAccepted: true,
        termsAccepted: true,
        aiReadinessScore: 60 + ((i * 7) % 35),
        raisedAmount: raised,
        investorCount: s.investors,
        submittedAt: new Date(launched.getTime() - 5 * 86400_000),
        launchedAt: launched,
        endDate: new Date(now + s.daysLeft * 86400_000),
        createdAt: new Date(launched.getTime() - 10 * 86400_000),
      })
      .returning();
    created.push({ id: p.id, seed: s, target });

    // Sample AI risk assessment (flagged isSample; real ones come from the Risk Assessor agent).
    const stageRisk: Record<string, number> = { 'Pre-seed': 5, Seed: 4, 'Early growth': 3, Growth: 3, Established: 2 };
    const base = stageRisk[s.stage] ?? 3;
    const dims = [
      ['business', 'Business model & traction', base, `${s.stage} business; traction is ${base >= 4 ? 'still early' : 'established'}.`],
      ['financial', 'Financial health & forecasts', Math.min(5, base + (i % 2)), 'Forecasts are ambitious relative to current revenue.'],
      ['market', 'Market & competition', 2 + (i % 3), 'Competitive local market with room for differentiation.'],
      ['team', 'Founder & team', Math.max(1, base - 1), 'Founder is identity-verified with relevant experience.'],
      ['execution', 'Execution & operations', base, 'Delivery depends on equipment arriving on schedule.'],
      ['jurisdiction', 'Country, currency & regulation', s.location === 'United Kingdom' ? 2 : 3 + (i % 2), s.location === 'United Kingdom' ? 'Stable regulatory environment.' : 'Currency movements can reduce returns in US dollars.'],
      ['terms', 'Deal terms & valuation', s.type === 'Royalty' ? 2 : 3, s.type === 'Royalty' ? 'Profit share pays out before any exit.' : 'Returns depend on a future exit.'],
      ['liquidity', 'Exit & liquidity', 5, 'Shares cannot easily be sold before an exit.'],
    ].map(([key, label, score, note]) => ({ key: key as string, label: label as string, score: score as number, note: note as string }));
    const avg = dims.reduce((a, d) => a + d.score, 0) / dims.length;
    const worst = Math.max(...dims.filter((d) => d.key !== 'liquidity').map((d) => d.score)); // same rule as src/server/risk.ts
    const score = Math.round(((0.7 * avg + 0.3 * worst - 1) / 4) * 100);
    const level = score < 35 ? 'LOWER' : score < 55 ? 'MODERATE' : score < 75 ? 'HIGH' : 'VERY_HIGH';
    await db.insert(schema.riskAssessments).values({
      projectId: p.id,
      level,
      score,
      dimensions: dims,
      keyRisks: [
        { title: 'Illiquid investment', severity: 'high', detail: 'You may not be able to sell your stake for many years.', mitigation: 'Only invest money you will not need.' },
        { title: 'Forecast risk', severity: base >= 4 ? 'high' : 'medium', detail: 'Revenue forecasts assume strong growth.', mitigation: 'Ask for monthly sales figures for the last year.' },
        { title: 'Currency risk', severity: s.location === 'United Kingdom' ? 'low' : 'medium', detail: 'Revenue is earned in local currency.', mitigation: 'Some costs are priced in the same currency.' },
      ],
      strengths: ['Identity-verified founder', `${s.investors} investors already backing it`],
      questionsForFounder: ['What are your monthly sales for the last 12 months?', 'What happens if the raise only reaches the minimum?', 'Who are your three largest customers?'],
      summary: `A ${s.stage.toLowerCase()} ${s.type === 'Royalty' ? 'profit-share' : s.type.toLowerCase()} opportunity in ${s.location}. The main risks are the early stage of the business and that the investment is hard to sell.`,
      provider: null,
      model: null,
      isSample: true,
    });
  }

  // A small portfolio for the demo investor (already counted in raised amounts).
  for (const [i, c] of created.slice(0, 5).entries()) {
    const amount = [500, 1200, 750, 250, 2000][i];
    await db.insert(schema.investments).values({
      investorId: investor.id,
      projectId: c.id,
      amount,
      processingFee: Math.round(amount * 0.02),
      equityPercentage: c.seed.type === 'Royalty' ? 0 : Math.round((amount / c.target) * c.seed.equity * 10000) / 10000,
      status: 'PAID',
      paymentReference: `SEED-${i}`,
      createdAt: new Date(now - (40 - i * 6) * 86400_000),
    });
  }

  await db.update(schema.users).set({ acuPromoBalance: 100 }).where(eq(schema.users.id, investor.id));

  // A funded revenue-share contract for the demo founder, part-way through servicing:
  // quarter 1 settled and paid, quarter 2 reported and waiting for review, quarter 3 running.
  {
    const backer = await mkUser('backer', 'Demo Backer', 'INVESTOR', 'Kenya');
    const start = new Date(now - 7 * 30 * 86400_000);
    const end = addMonths(start, 36);
    const [rp] = await db
      .insert(schema.projects)
      .values({
        ownerId: founderUser.id, status: 'FUNDED', outcome: 'SUCCESS', closedAt: start, slug: 'kivu-valley-honey', title: 'Kivu Valley Honey Co-operative',
        category: 'Agriculture & AgriTech', location: 'Congo, Democratic Republic of the', investmentStage: 'Operational', type: 'Royalty', currency: 'USD',
        shortSummary: 'Processing and export of raw honey from 400 beekeepers around Lake Kivu.',
        fullDescription: 'Sample revenue-share contract created for local development. It is not a real investment offer.',
        founderName: 'Amani Mbuyi', imageUrl: '/images/projects/coffee.jpg', fundingRequestAmount: 95238, fundingTarget: 100000, minimumInvestmentAmount: 10,
        raisedAmount: 100000, investorCount: 212, profitShareOffered: 5, royaltyRepaymentCap: 1.8, royaltyTermMonths: 36, royaltyPayoutFrequency: 'QUARTERLY',
        royaltyPayoutBasis: 'NET_COLLECTED_REVENUE', royaltyStatus: 'ACTIVE', royaltyStartAt: start, royaltyEndAt: end, endDate: start, launchedAt: new Date(start.getTime() - 50 * 86400_000),
        revenueForecast: 'Year 1: $180k · Year 2: $260k · Year 3: $340k', founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true,
      })
      .returning();
    for (const [who, amount] of [[investor, 500], [backer, 2000]] as const) {
      await db.insert(schema.investments).values({ investorId: who.id, projectId: rp.id, amount, processingFee: Math.round(amount * 0.02), status: 'PAID', paymentReference: `SEED-HONEY-${who.id.slice(0, 6)}`, createdAt: new Date(start.getTime() - 20 * 86400_000) });
    }
    const holders = [
      { investorId: investor.id, creditedMinor: 50000n, receivedMinor: 0n, carriedInMinor: 0n },
      { investorId: backer.id, creditedMinor: 200000n, receivedMinor: 0n, carriedInMinor: 0n },
    ];
    for (let index = 0; index < 3; index++) {
      const b = periodBounds(start, end, 'QUARTERLY', index);
      const reported = index < 2;
      const gross = [52_400_00n, 47_150_00n][index] ?? null;
      const deductions = [2_400_00n, 1_150_00n][index] ?? null;
      const basis = gross !== null && deductions !== null ? gross - deductions : null;
      const settled = index === 0;
      const alloc = settled && basis !== null ? allocatePeriod({ basisMinor: basis, rateBps: 500n, targetMinor: 10_000_000n, capHundredths: 180n, holders, isFinal: false }) : null;
      const [period] = await db
        .insert(schema.royaltyPeriods)
        .values({
          projectId: rp.id, index, periodStart: b.start, periodEnd: b.end, dueAt: new Date(b.end.getTime() + 30 * 86400_000), isFinal: b.isFinal,
          status: settled ? 'SETTLED' : reported ? 'EVIDENCE_RECEIVED' : 'OPEN', currency: 'USD', basis: 'NET_COLLECTED_REVENUE', rateBps: 500,
          grossReceiptsMinor: reported ? gross : null, deductionsMinor: reported ? deductions : null, basisMinor: reported ? basis : null,
          evidence: [], note: reported ? 'Sample period for local development.' : null, submittedBy: reported ? founderUser.id : null, submittedAt: reported ? new Date(b.end.getTime() + 5 * 86400_000) : null,
          approvedAt: settled ? new Date(b.end.getTime() + 8 * 86400_000) : null, poolMinor: alloc?.poolMinor ?? null, fundingMinor: alloc?.fundingMinor ?? null, residualMinor: alloc?.residualMinor ?? null,
          fundedAt: settled ? new Date(b.end.getTime() + 10 * 86400_000) : null, settledAt: settled ? new Date(b.end.getTime() + 10 * 86400_000) : null, paymentReference: settled ? 'SEED' : null,
        })
        .returning();
      if (alloc) {
        for (const r of alloc.results) {
          const h = holders.find((x) => x.investorId === r.investorId)!;
          await db.insert(schema.royaltyEntitlements).values({
            periodId: period.id, projectId: rp.id, investorId: r.investorId, currency: 'USD', creditedMinor: h.creditedMinor, targetMinor: 10_000_000n,
            grossMinor: r.grossMinor, allocatedMinor: r.allocatedMinor, payableMinor: r.payableMinor, status: 'PAID', transferReference: 'SEED', paidAt: period.settledAt,
          });
        }
      }
    }
  }
  await pool.end();

  console.log(`Seeded ${created.length} sample projects and demo accounts (password: ${DEMO_PASSWORD}):`);
  for (const r of ['investor', 'founder', 'admin', 'compliance']) console.log(`  ${r}@${DEMO_DOMAIN}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
