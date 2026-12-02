import type { Metadata } from 'next';
import { Block, CallToAction, ContentPage } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/about' },
    title: t('About | 3JN Fund'),
    description: t('3JN Fund is a worldwide crowdfunding platform connecting investors with growing businesses in every country, through equity and revenue-share crowdfunding.'),
  };
}

const PRINCIPLES: [string, string][] = [
  ['Founders keep control', 'Equity raises leave the founder with at least 51%, and no single investor can own more than 2.5%.'],
  ['Every fee shown first', 'Investors see the 2% fee before paying. Founders pay 5% only if their raise succeeds.'],
  ['Checked before listed', 'Identity checks for everyone, and an AI review and risk assessment for every opportunity, with people deciding anything unclear.'],
  ['Money handled by rules', 'Raises close automatically: successful ones pay out, failed ones refund everyone in full.'],
];

export default async function AboutPage() {
  const t = await getT();
  return (
    <ContentPage
      eyebrow={t('About')}
      title={t('Capital for real businesses, from people everywhere.')}
      intro={t('3JN Fund is a worldwide crowdfunding platform: anyone, anywhere can back growing businesses by owning shares or sharing in their revenue, including in the fast-growing markets that traditional finance overlooks.')}
    >
      <Block title={t('Why we exist')}>
        <div className="space-y-4 text-lg leading-relaxed text-[hsl(var(--lux-text)/0.86)]">
          <p>{t('Good businesses in fast-growing markets often cannot reach the investors who would back them, and many people who want to invest in those markets have no way in.')}</p>
          <p>{t('We make both sides possible on one platform, with the checks, clear terms and records that cross-border investing needs.')}</p>
        </div>
      </Block>

      <Block title={t('How we work')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {PRINCIPLES.map(([k, v]) => (
            <div key={k} className="panel p-5">
              <p className="font-bold">{t(k)}</p>
              <p className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{t(v)}</p>
            </div>
          ))}
        </div>
      </Block>

      <Block title={t('AI, with people in charge')} intro={t('AI agents do much of the day-to-day work: checking identity documents, reviewing listings, assessing risk and checking revenue reports. Each one can be set to recommend only, and they never reject anyone on their own. AI never guarantees success or returns.')} />

      <CallToAction />
    </ContentPage>
  );
}
