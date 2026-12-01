import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, CallToAction, ContentPage, Steps, Sum } from '@/components/landing/content-page';

export const metadata: Metadata = {
  title: 'How it works | 3JN Fund',
  description: 'How investing and raising money works on 3JN Fund: equity share and royalty / revenue-share deals, step by step, with every fee shown.',
};

export default function HowItWorksPage() {
  return (
    <ContentPage
      eyebrow="How it works"
      title="Two ways to invest. One clear process."
      intro="Back real businesses by owning shares, or by earning a share of their revenue. Every company is checked before it can raise, and every fee is shown before you pay."
    >
      <Block title="The two kinds of deal">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-6">
            <p className="flex items-center gap-2 text-lg font-extrabold"><span className="h-3 w-3 rounded-full bg-[var(--viz-1)]" />Equity share</p>
            <p className="mt-2 text-[hsl(var(--lux-muted))]">You buy shares and own part of the company. Returns usually come if the company is sold, lists, or pays dividends.</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>• The founder always keeps at least 51% and control</li>
              <li>• Investors together hold at most 49%</li>
              <li>• No one person can own more than 2.5%</li>
            </ul>
          </div>
          <div className="panel p-6">
            <p className="flex items-center gap-2 text-lg font-extrabold"><span className="h-3 w-3 rounded-full bg-[var(--viz-2)]" />Royalty / revenue share</p>
            <p className="mt-2 text-[hsl(var(--lux-muted))]">You receive an agreed share of the company&apos;s revenue (or profit), paid monthly, quarterly or yearly. You do not own shares.</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>• Payments stop at an agreed ceiling, for example 1.6× your money</li>
              <li>• Or at the end of the term, whichever comes first</li>
              <li>• Low revenue means low payments; nothing is guaranteed</li>
            </ul>
          </div>
        </div>
      </Block>

      <Block id="investors" title="For investors" intro="From sign-up to your first payment.">
        <Steps
          items={[
            { title: 'Create an account', body: 'Free. Takes a minute.' },
            { title: 'Verify your identity', body: 'A photo ID and a selfie. Our AI compliance checks usually finish within minutes.' },
            { title: 'Choose an opportunity', body: <>Filter by sector, stage, country and risk. Every listing shows an AI risk assessment. <Link href="/projects" className="text-[#7cc4ff] underline">Browse now</Link>.</> },
            { title: 'Invest', body: 'Pay by card through Stripe. You see your stake or share of revenue, and the 2% fee, before paying.' },
            { title: 'Raise closes', body: 'If it reaches its goal, your investment goes ahead. If not, you are refunded in full, including the fee.' },
            { title: 'Follow it', body: 'Your dashboard shows each holding, and revenue-share payments as they arrive.' },
          ]}
        />
      </Block>

      <Block id="founders" title="For founders" intro="Raise from a crowd without giving up control.">
        <Steps
          color="var(--viz-2)"
          items={[
            { title: 'Verify your identity', body: 'Required before your raise can go live.' },
            { title: 'Let AI build your raise', body: 'The Launch Copilot finds an opportunity, then writes your plan, terms, projections and pitch. Or use each AI tool yourself.' },
            { title: 'Choose your deal', body: 'Offer up to 49% equity, or a share of revenue with a ceiling and term you set.' },
            { title: 'Submit for review', body: 'AI reviewers check your listing and write its risk assessment, usually within minutes. A person reviews anything unclear.' },
            { title: 'Raise', body: 'Your raise goes live. Investors back you; you track progress on your dashboard.' },
            { title: 'Get paid', body: 'If you reach your goal, the money is sent to your bank. Revenue-share founders then report each period and pay investors their share.' },
          ]}
        />
      </Block>

      <Block title="What it costs" intro="Two fees, both shown before anyone pays.">
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title="Investor: invest £1,000" rows={[['Your investment', '£1,000'], ['Processing fee (2%)', '£20'], ['You pay', '£1,020']]} note="Only the £1,000 counts towards the raise. If the raise fails, you get all £1,020 back." />
          <Sum title="Founder: need £100,000" rows={[['Amount you need', '£100,000'], ['Success fee (5%), added to the target', '£5,000'], ['Public target', '£105,000']]} note="If the raise reaches its target you receive £100,000. If it fails, you pay nothing." />
        </div>
        <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">Full details, including AI credits, are on the <Link href="/fee-policy" className="text-[#7cc4ff] underline">fees page</Link>.</p>
      </Block>

      <CallToAction />
    </ContentPage>
  );
}
