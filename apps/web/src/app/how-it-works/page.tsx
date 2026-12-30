import type { Metadata } from 'next';
import Link from 'next/link';
import { Block, CallToAction, ContentPage, Steps, Sum } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/how-it-works' },
    title: t('How it works | 3JN Fund'),
    description: t('How investing and raising money works on 3JN Fund: equity share and royalty / revenue-share deals, step by step, with every fee shown.'),
  };
}

export default async function HowItWorksPage() {
  const t = await getT();
  return (
    <ContentPage
      eyebrow={t('How it works')}
      title={t('Two ways to invest. One clear process.')}
      intro={t('Back real businesses by owning shares, or by earning a share of their revenue. Every company is checked before it can raise, and every fee is shown before you pay.')}
    >
      <Block title={t('The two kinds of deal')}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-6">
            <p className="flex items-center gap-2 text-lg font-extrabold"><span className="h-3 w-3 rounded-full bg-[var(--viz-1)]" />{t('Equity share')}</p>
            <p className="mt-2 text-[hsl(var(--lux-muted))]">{t('You buy shares and own part of the company. Returns usually come if the company is sold, lists, or pays dividends.')}</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>• {t('The founder always keeps at least 51% and control')}</li>
              <li>• {t('Investors together hold at most 49%')}</li>
              <li>• {t('No one person can own more than 2.5%')}</li>
            </ul>
          </div>
          <div className="panel p-6">
            <p className="flex items-center gap-2 text-lg font-extrabold"><span className="h-3 w-3 rounded-full bg-[var(--viz-2)]" />{t('Royalty / revenue share')}</p>
            <p className="mt-2 text-[hsl(var(--lux-muted))]">{t("You receive an agreed share of the company's revenue (or profit), paid monthly, quarterly or yearly. You do not own shares.")}</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>• {t('Payments stop at an agreed ceiling, for example 1.6× your money')}</li>
              <li>• {t('Or at the end of the term, whichever comes first')}</li>
              <li>• {t('Low revenue means low payments; nothing is guaranteed')}</li>
            </ul>
          </div>
        </div>
      </Block>

      <Block id="investors" title={t('For investors')} intro={t('From sign-up to your first payment.')}>
        <Steps
          items={[
            { title: t('Create an account'), body: t('Free. Takes a minute, in English, French, Spanish, Portuguese, Swahili or Arabic. Turn on two-step sign-in for extra protection.') },
            { title: t('Verify your identity'), body: t('A photo ID and a selfie. Our AI compliance checks usually finish within minutes.') },
            { title: t('Choose an opportunity'), body: <>{t('Filter by sector, stage, country and risk. Every listing shows an AI risk assessment.')} <Link href="/projects" className="text-[#d9c99f] underline">{t('Browse now')}</Link>.</> },
            { title: t('Invest'), body: t('Pay by card through Stripe, or by mobile money where available. You see your stake or share of revenue, and the 2% fee, before paying.') },
            { title: t('Raise closes'), body: t('If it reaches its goal, your investment goes ahead. If not, you are refunded in full, including the fee.') },
            { title: t('Follow it'), body: t('Your dashboard shows each holding, and revenue-share payments as they arrive.') },
          ]}
        />
      </Block>

      <Block id="founders" title={t('For founders')} intro={t('Raise from a crowd without giving up control.')}>
        <Steps
          color="var(--viz-2)"
          items={[
            { title: t('Verify your identity'), body: t('Required before your raise can go live.') },
            { title: t('Let AI build your raise'), body: t('The Launch Copilot finds the opportunity and writes your plan, terms, projections and pitch, researched live for your country and sector. Already running a business? Write a short summary and the AI drafts the rest.') },
            { title: t('Choose your deal'), body: t('Offer up to 49% equity, or a share of revenue with a ceiling and term you set.') },
            { title: t('Submit for review'), body: t('Before you submit, an AI analyst risk-rates your raise exactly as investors will see it. AI reviewers then check the listing, usually within minutes, and a person reviews anything unclear.') },
            { title: t('Raise and promote'), body: t('Your raise goes live for 30 to 90 days, translated automatically for investors in six languages. Your promotion kit gives you ready-made posts, a QR code and figures showing which channel brings investors.') },
            { title: t('Get paid'), body: t('If you reach your goal, the money is sent to your bank. Revenue-share founders then report each period and pay investors their share.') },
          ]}
        />
      </Block>

      <Block title={t('What it costs')} intro={t('Two fees, both shown before anyone pays.')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Sum title={t('Investor: invest $1,000')} rows={[[t('Your investment'), '$1,000'], [t('Processing fee (2%)'), '$20'], [t('You pay'), '$1,020']]} note={t('Only the $1,000 counts towards the raise. If the raise fails, you get all $1,020 back.')} />
          <Sum title={t('Founder: need $100,000')} rows={[[t('Amount you need'), '$100,000'], [t('Success fee (5%), added to the target'), '$5,000'], [t('Public target'), '$105,000']]} note={t('If the raise reaches its target you receive $100,000. If it fails, you pay nothing.')} />
        </div>
        <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">{t('Full details, including AI credits, are on the fees page.')} <Link href="/fee-policy" className="text-[#d9c99f] underline">{t('See the fees')}</Link></p>
      </Block>

      <CallToAction />
    </ContentPage>
  );
}
