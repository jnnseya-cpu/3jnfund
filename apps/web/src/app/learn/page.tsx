import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, CallToAction, ContentPage, Faq, Sum } from '@/components/landing/content-page';

export const metadata: Metadata = {
  title: 'Learn | 3JN Fund',
  description: 'Plain-English guides to equity crowdfunding and revenue-share investing: how returns work, what the risks are, and the terms you will see.',
};

const TERMS: [string, string][] = [
  ['Equity', 'Shares in a company. You own a small part of it.'],
  ['Dilution', 'If the company issues new shares later, your percentage gets smaller even though you keep the same shares.'],
  ['Revenue share', 'A contract that pays you an agreed percentage of revenue for a period of time. No shares change hands.'],
  ['Ceiling', 'The most a revenue-share deal will pay you, as a multiple of what you invested, for example 1.6×.'],
  ['All-or-nothing', 'A raise only goes ahead if it reaches its goal. Otherwise everyone is refunded.'],
  ['Illiquid', 'Hard to sell. You should expect to hold an investment for years.'],
];

export default function LearnPage() {
  return (
    <ContentPage
      eyebrow="Learn"
      title="Investing in businesses, explained."
      intro="What you get with each kind of deal, how money comes back to you, and the risks to understand before you invest."
    >
      <Block title="Equity share: owning part of a company" intro="Your money buys new shares. The value of your stake rises or falls with the company.">
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title="Example: £100 in a £10,500 raise offering 49%" rows={[['Your share of the raise', '0.95%'], ['Your share of the company', '0.466667%']]} note="Share of company = your investment ÷ target × equity offered." />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">How you can make money</p>
            <p className="mt-2">If the company is sold or lists on a stock market, or pays dividends. Many young companies do neither for years, and many fail.</p>
          </div>
        </div>
      </Block>

      <Block title="Revenue share: a slice of the takings" intro="You are paid a percentage of what the business earns, until you reach the agreed ceiling or the term ends.">
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title="Example: £1,000 in a £100,000 raise sharing 5%" rows={[['Revenue this quarter', '£40,000'], ['Paid to all investors (5%)', '£2,000'], ['Your 1% of that', '£20']]} note="Payments stop once you have received the ceiling, for example 2.5× = £2,500, or when the term ends." />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">How payments are checked</p>
            <p className="mt-2">The founder reports each period with evidence such as bank statements. An independent reviewer checks it before anything is calculated. Founders can never approve their own figures.</p>
          </div>
        </div>
      </Block>

      <Block title="Words you will see">
        <dl className="grid gap-3 sm:grid-cols-2">
          {TERMS.map(([k, v]) => (
            <div key={k} className="panel p-5">
              <dt className="font-bold">{k}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{v}</dd>
            </div>
          ))}
        </dl>
      </Block>

      <Block title="Common questions">
        <Faq
          items={[
            { q: 'Can I lose all my money?', a: <>Yes. Most young businesses fail. Only invest money you can afford to lose, and spread it across several companies. Read the <Link href="/risks" className="text-[#7cc4ff] underline">risk warning</Link>.</> },
            { q: 'What is the AI risk level on each deal?', a: 'An assessment of eight areas such as finances, market, team and terms, scored by our AI risk assessor and turned into a level by fixed rules. It helps you compare deals; it is not advice or a guarantee.' },
            { q: 'Can I sell my investment?', a: 'Not on the platform at the moment. Plan to hold until the company is sold, lists, or the revenue-share contract ends.' },
            { q: 'What is the smallest amount I can invest?', a: 'Each founder sets a minimum, often £50 to £100.' },
            { q: 'What do I pay?', a: <>2% on top of your investment, refunded if the raise fails. See <Link href="/fee-policy" className="text-[#7cc4ff] underline">fees</Link>.</> },
          ]}
        />
      </Block>

      <CallToAction />
    </ContentPage>
  );
}
