import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EQUITY_RULES } from '@3jn/shared/deal-terms';
import { contactEmail } from '@3jn/shared/site';
import { Block, ContentPage, TranslationNotice } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/terms' },
    title: t('Terms of use | 3JN Fund'),
    description: t('The rules for using 3JN Fund: accounts, investing, raising money, fees, AI tools and your responsibilities.'),
  };
}

const UPDATED = '2 December 2026';

const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc space-y-2 pl-5 leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
);
const P = ({ children }: { children: React.ReactNode }) => <p className="leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{children}</p>;

/** Puts elements (links, bold words) into a translated sentence at its `{name}` placeholders. */
const rich = (text: string, parts: Record<string, React.ReactNode>) =>
  text.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? <Fragment key={i}>{parts[x] ?? `{${x}}`}</Fragment> : x));

export default async function TermsPage() {
  const t = await getT();
  return (
    <ContentPage eyebrow={t('Legal')} title={t('Terms of use')} intro={t('These terms apply when you use 3JN Fund, operated by 3JN CrowdFunding. Last updated {date}. Please read them with the risk warning and the privacy policy.', { date: t(UPDATED) })}>
      <TranslationNotice />
      <Block title={t('1. Using 3JN Fund')}>
        <List
          items={[
            t('You must be at least 18 and able to enter into a binding agreement.'),
            t('You must verify your identity before you invest or raise money. We may ask for more information at any time, and refuse or close an account where the law or our checks require it.'),
            t('Keep your password safe and tell us at once if you think someone else has used your account. You are responsible for what happens under your account.'),
            t("Do not misuse the platform: no false information, no one else's identity, no attempts to break its security, and no use for money laundering, fraud or any unlawful purpose."),
          ]}
        />
      </Block>

      <Block title={t('2. Investing')}>
        <List
          items={[
            <>{rich(t("3JN Fund lists two kinds of offer: {equity} (you buy shares in the company) and {royalty} (you receive an agreed share of the company's revenue or profit, up to a ceiling or until the term ends). You do not own shares in a revenue-share deal."), { equity: <strong>{t('equity share')}</strong>, royalty: <strong>{t('royalty / revenue share')}</strong> })}</>,
            <>{rich(t('Investing in early-stage businesses is high risk. You could lose all of the money you invest, you may not be able to sell your investment, and returns are never guaranteed. Read the {link} before investing.'), { link: <Link href="/risks" className="underline">{t('risk warning')}</Link> })}</>,
            t('Nothing on 3JN Fund is investment, legal or tax advice. AI risk assessments, scores and summaries are information to help your own decision, not a recommendation.'),
            t('All amounts are in US dollars. Equivalents in other currencies are approximate. You can pay by card or, where offered, by mobile money; your payment provider may convert the amount at its own rate.'),
            t("A raise stays open for between 1 and 3 months (30 to 90 days), as set by the founder. It succeeds only if it reaches its minimum by its closing date. If it does not, every investor is refunded their investment and the processing fee. The card or mobile-money provider's fee is not refunded."),
          ]}
        />
      </Block>

      <Block title={t('3. Ownership limits')}>
        <P>{t('To keep founders in control and spread risk, these limits apply to every equity raise and are enforced automatically:')}</P>
        <div className="mt-3">
          <List
            items={[
              t('The founder keeps at least {pct}% of the company.', { pct: EQUITY_RULES.founderMinPct }),
              t('Investors together can hold at most {pct}%.', { pct: EQUITY_RULES.investorPoolMaxPct }),
              t('No single investor can hold more than {single}%, and no group of connected investors more than {group}%.', { single: EQUITY_RULES.singleInvestorMaxPct, group: EQUITY_RULES.groupMaxPct }),
              t('In revenue-share deals, one person can hold at most {single}/{pool} of the investor payout pool.', { single: EQUITY_RULES.singleInvestorMaxPct, pool: EQUITY_RULES.investorPoolMaxPct }),
            ]}
          />
        </div>
      </Block>

      <Block title={t('4. Raising money')}>
        <List
          items={[
            t('Everything you publish about your business must be accurate, complete and not misleading, including figures produced with the AI tools. You are responsible for your listing.'),
            t('Every listing is reviewed (by AI reviewers and, where needed, by our team) before it goes live. We can ask for changes, refuse a listing or remove it.'),
            t('If your raise succeeds, you receive the amount you asked for, sent to your verified payout account. You must use the money as described in your listing.'),
            t('If you offered a revenue share, you must report your revenue or profit each period with evidence and pay investors their share on time, until they reach the agreed ceiling or the term ends.'),
          ]}
        />
      </Block>

      <Block title={t('5. Fees')}>
        <List
          items={[
            t("Investors pay a processing fee of 2% on top of the amount they invest, plus the card or mobile-money provider's fee. Both are shown before you pay. The 2% is refunded if the raise fails; the provider's fee is not."),
            t('Founders pay a success fee of 5% of the amount they need, added to their public target. It is kept only if the raise succeeds.'),
            <>{rich(t("AI tools are paid with AI credits (100 credits = $1), bought in packs of $10, $20 or $30, plus the card or mobile-money provider's fee shown before you pay. Each tool shows its price before it runs. See the {link}."), { link: <Link href="/fee-policy" className="underline">{t('fees page')}</Link> })}</>,
            t('Revenue-share payments are calculated exactly, to the cent, and rounded down for each investor so nobody is overpaid.'),
          ]}
        />
      </Block>

      <Block title={t('6. AI tools')}>
        <List
          items={[
            t('The AI tools and agents help with research, plans, terms, projections, pitches, risk assessments and compliance checks. Their output can be wrong or out of date: check it before you rely on it.'),
            t('What you type into the AI tools is processed by our AI providers to produce the result, as described in the privacy policy.'),
            t('Decisions that affect you, such as identity verification or listing approval, can be reviewed by a person. Contact us if you disagree with one.'),
          ]}
        />
      </Block>

      <Block title={t('7. Our responsibility')}>
        <List
          items={[
            t('We work to keep 3JN Fund available, accurate and secure, but cannot promise it will always be uninterrupted or free of errors.'),
            t('We are not responsible for the performance of the businesses listed, for decisions you make, or for losses caused by events outside our reasonable control. Nothing in these terms limits liability that cannot be limited by law.'),
            t('We may suspend or close an account that breaks these terms or where the law requires it. Your rights in investments already made are not affected by closing your account.'),
          ]}
        />
      </Block>

      <Block title={t('8. Changes and contact')}>
        <P>
          {rich(t('We may update these terms. We will tell you about important changes before they apply, by email or in your dashboard. Questions: {general}; complaints: {compliance}.'), {
            general: <a href={`mailto:${contactEmail('general')}`} className="underline">{contactEmail('general')}</a>,
            compliance: <a href={`mailto:${contactEmail('compliance')}`} className="underline">{contactEmail('compliance')}</a>,
          })}
        </P>
      </Block>
    </ContentPage>
  );
}
