import type { Metadata } from 'next';
import Link from 'next/link';
import { EQUITY_RULES } from '@3jn/shared/deal-terms';
import { contactEmail } from '@3jn/shared/site';
import { Block, ContentPage } from '@/components/landing/content-page';

export const metadata: Metadata = {
  title: 'Terms of use | 3JN Fund',
  description: 'The rules for using 3JN Fund: accounts, investing, raising money, fees, AI tools and your responsibilities.',
};

const UPDATED = '2 December 2026';

const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc space-y-2 pl-5 leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
);
const P = ({ children }: { children: React.ReactNode }) => <p className="leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{children}</p>;

export default function TermsPage() {
  return (
    <ContentPage eyebrow="Legal" title="Terms of use" intro={`These terms apply when you use 3JN Fund, operated by 3JN CrowdFunding. Last updated ${UPDATED}. Please read them with the risk warning and the privacy policy.`}>
      <Block title="1. Using 3JN Fund">
        <List
          items={[
            'You must be at least 18 and able to enter into a binding agreement.',
            'You must verify your identity before you invest or raise money. We may ask for more information at any time, and refuse or close an account where the law or our checks require it.',
            'Keep your password safe and tell us at once if you think someone else has used your account. You are responsible for what happens under your account.',
            'Do not misuse the platform: no false information, no one else\'s identity, no attempts to break its security, and no use for money laundering, fraud or any unlawful purpose.',
          ]}
        />
      </Block>

      <Block title="2. Investing">
        <List
          items={[
            <>3JN Fund lists two kinds of offer: <strong>equity share</strong> (you buy shares in the company) and <strong>royalty / revenue share</strong> (you receive an agreed share of the company&apos;s revenue or profit, up to a ceiling or until the term ends). You do not own shares in a revenue-share deal.</>,
            <>Investing in early-stage businesses is high risk. You could lose all of the money you invest, you may not be able to sell your investment, and returns are never guaranteed. Read the <Link href="/risks" className="underline">risk warning</Link> before investing.</>,
            'Nothing on 3JN Fund is investment, legal or tax advice. AI risk assessments, scores and summaries are information to help your own decision, not a recommendation.',
            'All amounts are in US dollars. Equivalents in other currencies are approximate. You can pay by card or, where offered, by mobile money; your payment provider may convert the amount at its own rate.',
            'A raise stays open for between 1 and 3 months (30 to 90 days), as set by the founder. It succeeds only if it reaches its minimum by its closing date. If it does not, every investor is refunded in full, including the processing fee.',
          ]}
        />
      </Block>

      <Block title="3. Ownership limits">
        <P>To keep founders in control and spread risk, these limits apply to every equity raise and are enforced automatically:</P>
        <div className="mt-3">
          <List
            items={[
              `The founder keeps at least ${EQUITY_RULES.founderMinPct}% of the company.`,
              `Investors together can hold at most ${EQUITY_RULES.investorPoolMaxPct}%.`,
              `No single investor can hold more than ${EQUITY_RULES.singleInvestorMaxPct}%, and no group of connected investors more than ${EQUITY_RULES.groupMaxPct}%.`,
              `In revenue-share deals, one person can hold at most ${EQUITY_RULES.singleInvestorMaxPct}/${EQUITY_RULES.investorPoolMaxPct} of the investor payout pool.`,
            ]}
          />
        </div>
      </Block>

      <Block title="4. Raising money">
        <List
          items={[
            'Everything you publish about your business must be accurate, complete and not misleading, including figures produced with the AI tools. You are responsible for your listing.',
            'Every listing is reviewed (by AI reviewers and, where needed, by our team) before it goes live. We can ask for changes, refuse a listing or remove it.',
            'If your raise succeeds, you receive the amount you asked for, sent to your verified payout account. You must use the money as described in your listing.',
            'If you offered a revenue share, you must report your revenue or profit each period with evidence and pay investors their share on time, until they reach the agreed ceiling or the term ends.',
          ]}
        />
      </Block>

      <Block title="5. Fees">
        <List
          items={[
            'Investors pay a processing fee of 2% on top of the amount they invest. It is shown before you pay and refunded if the raise fails.',
            'Founders pay a success fee of 5% of the amount they need, added to their public target. It is kept only if the raise succeeds.',
            <>AI tools are paid with AI credits (100 credits = $1), bought in packs of $10, $20 or $30. Each tool shows its price before it runs. See the <Link href="/fee-policy" className="underline">fees page</Link>.</>,
            'Revenue-share payments are calculated exactly, to the cent, and rounded down for each investor so nobody is overpaid.',
          ]}
        />
      </Block>

      <Block title="6. AI tools">
        <List
          items={[
            'The AI tools and agents help with research, plans, terms, projections, pitches, risk assessments and compliance checks. Their output can be wrong or out of date: check it before you rely on it.',
            'What you type into the AI tools is processed by our AI providers to produce the result, as described in the privacy policy.',
            'Decisions that affect you, such as identity verification or listing approval, can be reviewed by a person. Contact us if you disagree with one.',
          ]}
        />
      </Block>

      <Block title="7. Our responsibility">
        <List
          items={[
            'We work to keep 3JN Fund available, accurate and secure, but cannot promise it will always be uninterrupted or free of errors.',
            'We are not responsible for the performance of the businesses listed, for decisions you make, or for losses caused by events outside our reasonable control. Nothing in these terms limits liability that cannot be limited by law.',
            'We may suspend or close an account that breaks these terms or where the law requires it. Your rights in investments already made are not affected by closing your account.',
          ]}
        />
      </Block>

      <Block title="8. Changes and contact">
        <P>We may update these terms. We will tell you about important changes before they apply, by email or in your dashboard. Questions: <a href={`mailto:${contactEmail('general')}`} className="underline">{contactEmail('general')}</a>; complaints: <a href={`mailto:${contactEmail('compliance')}`} className="underline">{contactEmail('compliance')}</a>.</P>
      </Block>
    </ContentPage>
  );
}
