import 'server-only';
import { EQUITY_RULES, ROYALTY_RULES, basisMeta, frequencyLabel } from '@3jn/shared/deal-terms';
import { contactEmail } from '@3jn/shared/site';
import type { AgreementKind } from '@3jn/shared/documents';

/**
 * Approved agreement templates. The platform only fills in the facts of the deal
 * (names, amounts, percentages, dates); the wording itself never changes per deal.
 * Changing the wording means a new TEMPLATE_VERSION, so every signed copy can be
 * matched to the exact text it was signed under.
 *
 * These templates must be reviewed by a qualified lawyer in each country where the
 * platform operates before they are relied on.
 */
export const TEMPLATE_VERSION = '2026.12-1';

export type TemplateFacts = {
  project: {
    id: string;
    title: string;
    type: 'Equity' | 'Royalty';
    currency: string;
    location: string;
    raisedAmount: number;
    fundingTarget: number;
    equityOffered: number;
    profitShareOffered: number;
    royaltyRepaymentCap: number;
    royaltyTermMonths: number;
    royaltyPayoutFrequency: string;
    royaltyPayoutBasis: string;
    royaltyGraceDays: number;
    useOfFunds: string;
    closedAt: Date | null;
  };
  founder: { name: string; email: string };
  investor?: { name: string; email: string; amount: number; fee: number; equityPct: number; investmentId: string; date: Date };
  /** Total amount invested by all paid investors (for the investor's share of a revenue pool). */
  totalInvested: number;
  successFee: number;
  netToFounder: number;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (v: number, cur: string) => `${cur} ${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: Date | null) => (d ?? new Date()).toISOString().slice(0, 10);
const pct = (v: number, dp = 4) => `${Number(v.toFixed(dp))}%`;

function doc(title: string, ref: string, parties: string[], sections: [string, string[]][], f: TemplateFacts) {
  const body = sections
    .map(([h, paras], i) => `<h2>${i + 1}. ${esc(h)}</h2>${paras.map((p) => `<p>${p}</p>`).join('')}`)
    .join('');
  return `<article class="agreement">
<header><p class="ref">Reference ${esc(ref)} · Template ${TEMPLATE_VERSION} · Generated ${date(new Date())}</p><h1>${esc(title)}</h1>
<p><strong>Offer:</strong> ${esc(f.project.title)}${f.project.location ? ` (${esc(f.project.location)})` : ''}</p>
<h2>Parties</h2><ul>${parties.map((p) => `<li>${p}</li>`).join('')}</ul></header>
${body}
<h2>Signature</h2><p>By signing electronically on 3JN Fund, the signing party confirms they have read this agreement in full, that the information they gave is true, and that an electronic signature binds them as a handwritten one would. The platform records the signer’s typed name, the date and time, their IP address and device, and a fingerprint (SHA-256) of this exact text.</p>
</article>`;
}

const PLATFORM = `<strong>3JN Fund</strong>, operator of the 3JN Fund crowdfunding platform (the “Platform”), contact ${esc(contactEmail('compliance'))}`;

function common(f: TemplateFacts): [string, string[]][] {
  return [
    ['Risk acknowledgement', [
      'Investing in early-stage and private businesses is risky. The investment may lose all its value, may pay no dividends or revenue share, cannot easily be sold, and may be diluted by later share issues. Past performance and forecasts are not guarantees. Neither the Platform nor the Issuer guarantees any return.',
    ]],
    ['Information rights', [
      'The Issuer will publish an update to investors on the Platform at least every quarter, covering trading, use of funds, material events and risks, and will publish annual accounts within six months of each financial year end.',
      'The Issuer will tell investors through the Platform within ten working days of any event that materially affects the business or the investors’ rights.',
    ]],
    ['Transfers', [
      'Investors may not sell or transfer their rights without the Issuer’s consent (not to be unreasonably withheld) and recording on the Platform. Any transfer must keep every holder within the limits in this agreement.',
    ]],
    ['Data and records', [
      'The Platform keeps the register of investors, this agreement, the signature records and all payments, and processes personal data as described in its Privacy Policy.',
    ]],
    ['Disputes and governing law', [
      'The parties will first try to settle any dispute through the Platform’s complaints process (support@3jncrowdfunding.com). If it is not settled within 30 days, it will be referred to the courts of the place where the Issuer is incorporated, unless the parties agree to arbitration.',
      `This agreement is governed by the laws of the Issuer’s place of incorporation${f.project.location ? ` (${esc(f.project.location)})` : ''}.`,
    ]],
  ];
}

function issuerEquity(f: TemplateFacts, ref: string) {
  const p = f.project;
  return doc('Issuer agreement: share issue', ref, [`${esc(f.founder.name)} for and on behalf of the issuing company of “${esc(p.title)}” (the “Issuer”)`, PLATFORM], [
    ['The raise', [
      `The Issuer raised <strong>${money(p.raisedAmount, p.currency)}</strong> from investors on the Platform for <strong>${pct(p.equityOffered, 2)}</strong> of its shares if the full target of ${money(p.fundingTarget, p.currency)} was reached, with each investor’s percentage in proportion to their investment.`,
      `After the Platform’s success fee of ${money(f.successFee, p.currency)}, the Issuer will receive <strong>${money(f.netToFounder, p.currency)}</strong>, paid only after this agreement is signed and the required company documents are accepted.`,
    ]],
    ['Issuing the shares', [
      'Within 30 days of receiving the funds the Issuer will issue fully paid shares to each investor (directly or through a nominee appointed by the Platform), record them in its register of members, and give the Platform evidence of the issue.',
      `The shares rank equally with the founder’s ordinary shares for dividends, votes (unless held through a nominee) and any sale or winding up.`,
    ]],
    ['Ownership limits', [
      `The founder and the founding team will keep at least <strong>${EQUITY_RULES.founderMinPct}%</strong> of the company. All investors from the Platform together will hold at most <strong>${EQUITY_RULES.investorPoolMaxPct}%</strong>. No single investor will hold more than <strong>${EQUITY_RULES.singleInvestorMaxPct}%</strong>, and no connected group more than <strong>${EQUITY_RULES.groupMaxPct}%</strong>.`,
    ]],
    ['Use of funds', [
      p.useOfFunds ? `The Issuer will use the money as described on the offer page: ${esc(p.useOfFunds.slice(0, 1500))}` : 'The Issuer will use the money as described on the offer page.',
      'Any material change needs the approval of investors holding more than half of the shares issued through the Platform.',
    ]],
    ['Investor protections', [
      'Pre-emption: before issuing new shares the Issuer will offer them first to existing shareholders, in proportion to their holdings, on the same terms.',
      'Tag-along: if the founder sells control of the company, investors may sell their shares on the same terms. Drag-along: if holders of at least 75% of the shares accept an offer for the whole company, investors will sell on the same terms.',
      'Related parties: transactions with the founder, directors or their relatives must be at market terms and disclosed in the next investor update.',
    ]],
    ...common(f),
  ], f);
}

function issuerRevenueShare(f: TemplateFacts, ref: string) {
  const p = f.project;
  const basis = basisMeta(p.royaltyPayoutBasis);
  return doc('Issuer agreement: revenue share', ref, [`${esc(f.founder.name)} for and on behalf of the business behind “${esc(p.title)}” (the “Issuer”)`, PLATFORM], [
    ['The raise', [
      `The Issuer raised <strong>${money(p.raisedAmount, p.currency)}</strong> from investors on the Platform in exchange for a share of its ${esc(basis.label.toLowerCase())}.`,
      `After the Platform’s success fee of ${money(f.successFee, p.currency)}, the Issuer will receive <strong>${money(f.netToFounder, p.currency)}</strong>, paid only after this agreement is signed and the required company documents are accepted.`,
    ]],
    ['The revenue share', [
      `The Issuer will pay the investors, together, <strong>${pct(p.profitShareOffered, 2)}</strong> of its ${esc(basis.label.toLowerCase())} for each ${esc(frequencyLabel(p.royaltyPayoutFrequency).toLowerCase())} period, shared between investors in proportion to the amounts they invested.`,
      `${esc(basis.grossLabel)} is counted before ${esc(basis.deductionsLabel.toLowerCase())}. Nothing else may be deducted.`,
      `Payments continue until every investor has received <strong>${p.royaltyRepaymentCap}×</strong> what they invested or <strong>${p.royaltyTermMonths} months</strong> have passed, whichever comes first. The revenue share is capped at ${ROYALTY_RULES.revenueShareMaxPct}% under the Platform’s rules.`,
    ]],
    ['Reporting and payment', [
      `Within ${p.royaltyGraceDays} days of the end of each period the Issuer will report the period’s figures on the Platform with evidence (bank statements, sales reports or invoices) and pay the amount due to the Platform for distribution.`,
      'Late payments carry interest at 1% a month from the due date. Two missed periods allow the Platform, on behalf of the investors, to demand everything due and to take recovery action.',
      'Audit: the Platform, or an accountant it appoints, may inspect the Issuer’s books for any period once a year on 10 working days’ notice. If revenue was under-reported by more than 5%, the Issuer pays the shortfall and the cost of the audit.',
    ]],
    ['Early repayment', [
      'The Issuer may end the agreement early at any time by paying each investor the difference between the cap and what they have already received.',
    ]],
    ...common(f),
  ], f);
}

function investorSubscription(f: TemplateFacts, ref: string) {
  const p = f.project;
  const i = f.investor!;
  return doc('Subscription agreement', ref, [`<strong>${esc(i.name)}</strong> (the “Investor”)`, `The issuing company of “${esc(p.title)}”, represented by ${esc(f.founder.name)} (the “Issuer”)`, PLATFORM], [
    ['Subscription', [
      `On ${date(i.date)} the Investor paid <strong>${money(i.amount, p.currency)}</strong> (plus a ${money(i.fee, p.currency)} Platform processing fee) to subscribe for shares in the Issuer, equal to <strong>${pct(i.equityPct)}</strong> of the company on the terms of the offer.`,
      'The Issuer will issue the shares within 30 days of receiving the funds and record them in its register, directly or through a nominee appointed by the Platform. The Investor’s holding and this agreement are kept in their 3JN Fund portfolio.',
    ]],
    ['Limits', [
      `No single investor may hold more than ${EQUITY_RULES.singleInvestorMaxPct}% of the Issuer (a connected group ${EQUITY_RULES.groupMaxPct}%). Investors from the Platform together hold at most ${EQUITY_RULES.investorPoolMaxPct}% and the founder keeps at least ${EQUITY_RULES.founderMinPct}%.`,
    ]],
    ['Rights attached to the shares', [
      'Ordinary shares ranking equally with the founder’s shares for dividends and on a sale or winding up. Pre-emption on new issues, tag-along if control is sold, and drag-along when holders of 75% accept an offer for the whole company, as set out in the issuer agreement.',
    ]],
    ['Investor confirmations', [
      'The Investor confirms they are investing for themselves, with money that is lawfully theirs, that they understand they may lose all of it, and that this investment is a small part of a diversified portfolio.',
    ]],
    ...common(f),
  ], f);
}

function investorRevenueShare(f: TemplateFacts, ref: string) {
  const p = f.project;
  const i = f.investor!;
  const basis = basisMeta(p.royaltyPayoutBasis);
  const share = f.totalInvested ? (i.amount / f.totalInvested) * 100 : 0;
  return doc('Revenue-share agreement', ref, [`<strong>${esc(i.name)}</strong> (the “Investor”)`, `The business behind “${esc(p.title)}”, represented by ${esc(f.founder.name)} (the “Issuer”)`, PLATFORM], [
    ['Investment', [
      `On ${date(i.date)} the Investor paid <strong>${money(i.amount, p.currency)}</strong> (plus a ${money(i.fee, p.currency)} Platform processing fee). This is <strong>${pct(share, 2)}</strong> of the ${money(f.totalInvested, p.currency)} raised, so the Investor receives that share of every payment the Issuer makes to investors.`,
    ]],
    ['What the Investor receives', [
      `Investors together receive ${pct(p.profitShareOffered, 2)} of the Issuer’s ${esc(basis.label.toLowerCase())}, paid ${esc(frequencyLabel(p.royaltyPayoutFrequency).toLowerCase())}, until they have received <strong>${p.royaltyRepaymentCap}×</strong> what they invested (for this Investor: ${money(i.amount * p.royaltyRepaymentCap, p.currency)}) or ${p.royaltyTermMonths} months have passed.`,
      `One person may hold at most ${ROYALTY_RULES.individualPoolShare.num / 10}/${ROYALTY_RULES.individualPoolShare.den / 10} of the investor pool.`,
      'Payments depend on the Issuer’s revenue. If revenue is low, payments are low, and the cap may never be reached. This is not a loan and is not guaranteed.',
    ]],
    ['Collection on the Investor’s behalf', [
      'The Investor appoints the Platform to receive reports and payments from the Issuer, check them, distribute them, and take recovery action on late payments for all investors together.',
    ]],
    ['Investor confirmations', [
      'The Investor confirms they are investing for themselves, with money that is lawfully theirs, that they understand they may lose all of it, and that this investment is a small part of a diversified portfolio.',
    ]],
    ...common(f),
  ], f);
}

export function renderAgreement(kind: AgreementKind, f: TemplateFacts, ref: string): string {
  switch (kind) {
    case 'ISSUER_EQUITY':
      return issuerEquity(f, ref);
    case 'ISSUER_REVENUE_SHARE':
      return issuerRevenueShare(f, ref);
    case 'INVESTOR_SUBSCRIPTION':
      return investorSubscription(f, ref);
    case 'INVESTOR_REVENUE_SHARE':
      return investorRevenueShare(f, ref);
  }
}
