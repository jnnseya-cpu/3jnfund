import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, ContentPage, Faq, Sum, TranslationNotice } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/fee-policy' },
    title: t('Fees | 3JN Fund'),
    description: t("What investors and founders pay on 3JN Fund: a 2% investor processing fee, a 5% founder success fee charged only on success, optional AI credits, and the card or mobile-money provider's fee on top of any payment."),
  };
}

/** Puts elements (links) into a translated sentence at its `{name}` placeholders. */
const rich = (text: string, parts: Record<string, React.ReactNode>) =>
  text.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? <Fragment key={i}>{parts[x] ?? `{${x}}`}</Fragment> : x));

export default async function FeesPage() {
  const t = await getT();
  const CREDIT_PACKS = [
    { price: '$10', credits: '1,000', extra: '' },
    { price: '$20', credits: '2,200', extra: t('10% bonus') },
    { price: '$30', credits: '3,520', extra: t('17% bonus') },
  ];
  const TOOL_COSTS: [string, string][] = [
    [t('Niche finder'), '25'],
    [t('Suggest terms'), '15'],
    [t('Readiness check'), '50'],
    [t('Pitch writer'), '75'],
    [t('Financial projections'), '100'],
    [t('Financials writer (Start a raise)'), '100'],
    [t('Raise autopilot (Start a raise)'), '150'],
    [t('Ask AI, per answer (signed in)'), '5'],
  ];
  return (
    <ContentPage
      eyebrow={t('Fees')}
      title={t('Simple fees, shown before you pay.')}
      intro={t("Investors pay 2% on top of what they invest, plus the card or mobile-money provider's fee, shown before paying. Founders pay 5%, and only if their raise succeeds.")}
    >
      <TranslationNotice />
      <Block title={t('Investors')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title={t('Investing $500')} rows={[[t('Investment (counts towards the raise)'), '$500.00'], [t('Processing fee (2%)'), '$10.00'], [t('Card fee (Stripe, 4.4% + $0.30)'), '$23.79'], [t('Total you pay'), '$533.79']]} />
          <div className="panel p-5 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
            <p className="font-bold text-white">{t('When the fee is refunded')}</p>
            <p className="mt-2">{t('If a raise closes without reaching its goal, every investor is refunded in full, investment and fee.')}</p>
            <p className="mt-3 font-bold text-white">{t('Revenue-share payments')}</p>
            <p className="mt-2">{t('No platform fee is taken from the payments founders make to you.')}</p>
          </div>
        </div>
      </Block>

      <Block title={t('Founders')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title={t('Needing $100,000')} rows={[[t('Amount you need'), '$100,000'], [t('Success fee (5%)'), '$5,000'], [t('Public target investors see'), '$105,000']]} />
          <Sum title={t('If the raise succeeds')} rows={[[t('Raised from investors'), '$105,000'], [t('Success fee kept by 3JN Fund'), '−$5,000'], [t('Paid to you'), '$100,000']]} note={t('If you set a lower minimum and close there, the fee is the same proportion of what was raised. If the raise fails, you pay nothing.')} />
        </div>
      </Block>

      <Block title={t('AI credits')} intro={t("Founders' AI tools use credits, and every account starts with 100 free. Ask AI is free to try without an account (up to US$0.20 of AI use); once signed in, each answer costs 5 credits.")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <p className="font-bold">{t('Credit packs')}</p>
            <ul className="tnum mt-3 space-y-2 text-sm">
              {CREDIT_PACKS.map((p) => (
                <li key={p.price} className="flex justify-between gap-3"><span>{p.price}</span><span className="text-[hsl(var(--lux-muted))]">{t('{n} credits', { n: p.credits })}{p.extra && ` · ${p.extra}`}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-[hsl(var(--lux-muted))]">{t("Plus the card or mobile-money provider's fee, shown before you pay (card 4.4% + $0.30; mobile money 3.5%).")}</p>
          </div>
          <div className="panel p-5">
            <p className="font-bold">{t('Cost per use')}</p>
            <ul className="tnum mt-3 space-y-2 text-sm">
              {TOOL_COSTS.map(([k, v]) => <li key={k} className="flex justify-between gap-3"><span>{k}</span><span className="text-[hsl(var(--lux-muted))]">{t('{n} credits', { n: v })}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('You are never charged for a request that fails.')}</p>
          </div>
        </div>
      </Block>

      <Block title={t('Questions')}>
        <Faq
          items={[
            { q: t('Are there any monthly or account fees?'), a: t('No. Creating an account and browsing are free.') },
            { q: t('Can I pay in my own currency?'), a: t("Every amount on 3JN Fund is in US dollars, and that is what is recorded. You can choose your own currency to see approximate equivalents next to dollar amounts, and where your card supports it checkout can charge you in that currency at the payment provider's rate.") },
            { q: t('How are amounts rounded?'), a: t('Every amount is in US dollars. Investments are in whole dollars. Revenue-share payments are calculated exactly in cents, always rounding down for each investor so nobody is overpaid.') },
            { q: t('Do card fees come on top?'), a: t("Yes, on every payment: investments, AI credit packs and revenue-share payments. Card (Stripe): 4.4% + $0.30. Mobile money (BitriPay or KODA): 3.5%. The exact amount is shown before you pay. It goes to the payment provider, not to 3JN Fund, and it is not refunded if a raise fails, because the provider keeps it.") },
            { q: t('Can fees change?'), a: <>{rich(t('Any change applies only to new raises, never to money already committed. See the {link}.'), { link: <Link href="/terms" className="text-[#d9c99f] underline">{t('terms')}</Link> })}</> },
          ]}
        />
      </Block>
    </ContentPage>
  );
}
