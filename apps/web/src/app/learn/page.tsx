import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, CallToAction, ContentPage, Faq, Sum } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/learn' },
    title: t('Learn | 3JN Fund'),
    description: t('Plain-English guides to equity crowdfunding and revenue-share investing: how returns work, what the risks are, and the terms you will see.'),
  };
}

const TERMS: [string, string][] = [
  ['Equity', 'Shares in a company. You own a small part of it.'],
  ['Dilution', 'If the company issues new shares later, your percentage gets smaller even though you keep the same shares.'],
  ['Revenue share', 'A contract that pays you an agreed percentage of revenue for a period of time. No shares change hands.'],
  ['Ceiling', 'The most a revenue-share deal will pay you, as a multiple of what you invested, for example 1.6×.'],
  ['All-or-nothing', 'A raise only goes ahead if it reaches its goal. Otherwise everyone is refunded.'],
  ['Illiquid', 'Hard to sell. You should expect to hold an investment for years.'],
];

export default async function LearnPage() {
  const t = await getT();
  return (
    <ContentPage
      eyebrow={t('Learn')}
      title={t('Investing in businesses, explained.')}
      intro={t('What you get with each kind of deal, how money comes back to you, and the risks to understand before you invest.')}
    >
      <Block title={t('Equity share: owning part of a company')} intro={t('Your money buys new shares. The value of your stake rises or falls with the company.')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title={t('Example: $100 in a $10,500 raise offering 49%')} rows={[[t('Your share of the raise'), '0.95%'], [t('Your share of the company'), '0.466667%']]} note={t('Share of company = your investment ÷ target × equity offered.')} />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">{t('How you can make money')}</p>
            <p className="mt-2">{t('If the company is sold or lists on a stock market, or pays dividends. Many young companies do neither for years, and many fail.')}</p>
          </div>
        </div>
      </Block>

      <Block title={t('Revenue share: a slice of the takings')} intro={t('You are paid a percentage of what the business earns, until you reach the agreed ceiling or the term ends.')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title={t('Example: $1,000 in a $100,000 raise sharing 5%')} rows={[[t('Revenue this quarter'), '$40,000'], [t('Paid to all investors (5%)'), '$2,000'], [t('Your 1% of that'), '$20']]} note={t('Payments stop once you have received the ceiling, for example 2.5× = $2,500, or when the term ends.')} />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">{t('How payments are checked')}</p>
            <p className="mt-2">{t('The founder reports each period with evidence such as bank statements. An independent reviewer checks it before anything is calculated. Founders can never approve their own figures.')}</p>
          </div>
        </div>
      </Block>

      <Block title={t('Words you will see')}>
        <dl className="grid gap-3 sm:grid-cols-2">
          {TERMS.map(([k, v]) => (
            <div key={k} className="panel p-5">
              <dt className="font-bold">{t(k)}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{t(v)}</dd>
            </div>
          ))}
        </dl>
      </Block>

      <Block title={t('Common questions')}>
        <Faq
          items={[
            { q: t('Can I lose all my money?'), text: t('Yes. Most young businesses fail. Only invest money you can afford to lose, and spread it across several companies.'), a: <>{t('Yes. Most young businesses fail. Only invest money you can afford to lose, and spread it across several companies.')} <Link href="/risks" className="text-[#d9c99f] underline">{t('Read the risk warning')}</Link>.</> },
            { q: t('What is the AI risk level on each deal?'), a: t('An assessment of eight areas such as finances, market, team and terms, scored by our AI risk assessor and turned into a level by fixed rules. It helps you compare deals; it is not advice or a guarantee.') },
            { q: t('Can I sell my investment?'), a: t('Not on the platform at the moment. Plan to hold until the company is sold, lists, or the revenue-share contract ends.') },
            { q: t('What is the smallest amount I can invest?'), a: t('Each founder sets a minimum, often $50 to $100.') },
            { q: t('Is my money safe while a raise is open?'), a: <>{t('Your payment is confirmed directly with the payment provider, and if the raise misses its goal you are refunded in full, including the fee. Your account is protected by identity checks and optional two-step sign-in.')} <Link href="/security" className="text-[#d9c99f] underline">{t('How we keep you safe')}</Link>.</> },
            { q: t('Which languages can I use?'), a: t('English, French, Spanish, Portuguese, Swahili and Arabic. The site follows your device language, and every raise is translated automatically; you can switch language at any time.') },
            { q: t('What do I pay?'), a: <>{t("2% on top of your investment, refunded if the raise fails, plus the card or mobile-money provider's fee.")} <Link href="/fee-policy" className="text-[#d9c99f] underline">{t('See the fees')}</Link>.</> },
          ]}
        />
      </Block>

      <CallToAction />
    </ContentPage>
  );
}
