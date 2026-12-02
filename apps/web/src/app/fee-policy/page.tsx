import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, ContentPage, Faq, Sum } from '@/components/landing/content-page';

export const metadata: Metadata = {
  title: 'Fees | 3JN Fund',
  description: 'What investors and founders pay on 3JN Fund: a 2% investor processing fee, a 5% founder success fee charged only on success, and optional AI credits.',
};

const CREDIT_PACKS = [
  { price: '$10', credits: '1,000', extra: '' },
  { price: '$20', credits: '2,200', extra: '10% bonus' },
  { price: '$30', credits: '3,520', extra: '17% bonus' },
];
const TOOL_COSTS: [string, string][] = [
  ['Niche finder', '25'],
  ['Suggest terms', '15'],
  ['Readiness check', '50'],
  ['Pitch writer', '75'],
  ['Financial projections', '100'],
];

export default function FeesPage() {
  return (
    <ContentPage
      eyebrow="Fees"
      title="Simple fees, shown before you pay."
      intro="Investors pay 2% on top of what they invest. Founders pay 5%, and only if their raise succeeds. Nothing else is charged on investments."
    >
      <Block title="Investors">
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title="Investing $500" rows={[['Investment (counts towards the raise)', '$500.00'], ['Processing fee (2%)', '$10.00'], ['Total you pay', '$510.00']]} />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">When the fee is refunded</p>
            <p className="mt-2">If a raise closes without reaching its goal, every investor is refunded in full, investment and fee.</p>
            <p className="mt-3 font-bold text-white">Revenue-share payments</p>
            <p className="mt-2">No platform fee is taken from the payments founders make to you.</p>
          </div>
        </div>
      </Block>

      <Block title="Founders">
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title="Needing $100,000" rows={[['Amount you need', '$100,000'], ['Success fee (5%)', '$5,000'], ['Public target investors see', '$105,000']]} />
          <Sum title="If the raise succeeds" rows={[['Raised from investors', '$105,000'], ['Success fee kept by 3JN Fund', '−$5,000'], ['Paid to you', '$100,000']]} note="If you set a lower minimum and close there, the fee is the same proportion of what was raised. If the raise fails, you pay nothing." />
        </div>
      </Block>

      <Block title="AI credits" intro="Founders' AI tools use credits. Every account starts with 100 free credits, and the Ask AI assistant is free.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <p className="font-bold">Credit packs</p>
            <ul className="tnum mt-3 space-y-2 text-sm">
              {CREDIT_PACKS.map((p) => (
                <li key={p.price} className="flex justify-between gap-3"><span>{p.price}</span><span className="text-[hsl(var(--lux-muted))]">{p.credits} credits{p.extra && ` · ${p.extra}`}</span></li>
              ))}
            </ul>
          </div>
          <div className="panel p-5">
            <p className="font-bold">Cost per use</p>
            <ul className="tnum mt-3 space-y-2 text-sm">
              {TOOL_COSTS.map(([k, v]) => <li key={k} className="flex justify-between gap-3"><span>{k}</span><span className="text-[hsl(var(--lux-muted))]">{v} credits</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">You are never charged for a request that fails.</p>
          </div>
        </div>
      </Block>

      <Block title="Questions">
        <Faq
          items={[
            { q: 'Are there any monthly or account fees?', a: 'No. Creating an account and browsing are free.' },
            { q: 'Can I pay in my own currency?', a: 'Every amount on 3JN Fund is in US dollars, and that is what is recorded. You can choose your own currency to see approximate equivalents next to dollar amounts, and where your card supports it checkout can charge you in that currency at the payment provider\'s rate.' },
            { q: 'How are amounts rounded?', a: 'Every amount is in US dollars. Investments are in whole dollars. Revenue-share payments are calculated exactly in cents, always rounding down for each investor so nobody is overpaid.' },
            { q: 'Do card fees come on top?', a: 'No. Card processing costs are paid by 3JN Fund out of the 2% fee.' },
            { q: 'Can fees change?', a: <>Any change applies only to new raises, never to money already committed. See the <Link href="/terms" className="text-[#d9c99f] underline">terms</Link>.</> },
          ]}
        />
      </Block>
    </ContentPage>
  );
}
