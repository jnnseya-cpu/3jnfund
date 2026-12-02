import { Fragment } from 'react';
import type { Metadata } from 'next';
import { contactEmail } from '@3jn/shared/site';
import { Block, ContentPage, TranslationNotice } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/privacy' },
    title: t('Privacy policy | 3JN Fund'),
    description: t('What personal data 3JN Fund collects, why, who processes it, how long it is kept, and your rights.'),
  };
}

const UPDATED = '2 December 2026';

const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc space-y-2 pl-5 leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
);
const P = ({ children }: { children: React.ReactNode }) => <p className="leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{children}</p>;

/** Puts elements (links) into a translated sentence at its `{name}` placeholders. */
const rich = (text: string, parts: Record<string, React.ReactNode>) =>
  text.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? <Fragment key={i}>{parts[x] ?? `{${x}}`}</Fragment> : x));

export default async function PrivacyPage() {
  const t = await getT();
  const PROCESSORS: [string, string][] = [
    ['Vercel', t('hosting of the website and the platform')],
    ['Neon', t('the database, including uploaded documents')],
    ['Stripe', t('card payments, refunds and payouts to founders')],
    [t('BitriPay and KODA'), t('mobile-money payments, when you choose them')],
    ['Plaid', t('bank account linking, when you choose it')],
    ['Hostinger', t('sending email')],
    ['Twilio', t('SMS and WhatsApp messages, when switched on')],
    [t('Anthropic, OpenAI and Google'), t('the AI tools and agents (what you enter into them, and listing and verification details they check)')],
  ];
  return (
    <ContentPage eyebrow={t('Legal')} title={t('Privacy policy')} intro={t('How 3JN CrowdFunding ("we") handles your personal data on 3JN Fund. Last updated {date}.', { date: t(UPDATED) })}>
      <TranslationNotice />
      <Block title={t('What we collect')}>
        <List
          items={[
            <><strong>{t('Account details:')}</strong> {t('name, email, phone number, country, preferred currency, and your password (stored only as a secure hash).')}</>,
            <><strong>{t('Identity verification:')}</strong> {t('date of birth, address, photo ID, a selfie and proof of address, as required by anti-money-laundering rules.')}</>,
            <><strong>{t('Investments and payments:')}</strong> {t('what you invest in, amounts, payment references and refunds. Card and mobile-money details are handled by the payment providers; we do not store card numbers.')}</>,
            <><strong>{t('Linked bank accounts')}</strong> {t("(only if you link one): the bank name, account name, last four digits and the account holder's name, to confirm the account is yours.")}</>,
            <><strong>{t('Founders:')}</strong> {t('the business information, figures, pictures and videos you publish, and revenue reports with their evidence.')}</>,
            <><strong>{t('Use of the platform:')}</strong> {t('notifications sent to you and how they were delivered, your notification choices, sign-in records (including IP address and device type, used for security alerts), and a log of important actions.')}</>,
            <><strong>{t('AI tools:')}</strong> {t('what you type into them and the results.')}</>,
          ]}
        />
      </Block>

      <Block title={t('Why we use it')}>
        <List
          items={[
            t('To run your account and the services you ask for: investing, raising money, payments, payouts and revenue-share payments.'),
            t('To meet legal duties: identity checks, anti-money-laundering and fraud checks, record keeping and reporting to authorities when required.'),
            t('To keep the platform secure, for example warning you about a sign-in from a new device.'),
            t('To send you the notices you need (by in-app message, email, SMS or WhatsApp, as you choose). Security, money and compliance notices are always sent.'),
            t('To assess listings: AI agents review listings and identity applications and write risk assessments. Our team can review any of these decisions; ask us if you disagree with one.'),
          ]}
        />
        <div className="mt-3"><P>{t('We do not sell your personal data.')}</P></div>
      </Block>

      <Block title={t('Who processes it for us')}>
        <P>{t('These service providers process data on our behalf, only for the purposes above:')}</P>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {PROCESSORS.map(([who, what]) => (
            <div key={who} className="rounded-xl bg-white/[0.03] p-3"><dt className="font-semibold">{who}</dt><dd className="mt-0.5 text-[hsl(var(--lux-muted))]">{what}</dd></div>
          ))}
        </dl>
        <div className="mt-3"><P>{t('We also share information when the law requires it (for example with regulators or law enforcement), and with founders only what is needed for their raise (such as the fact that you invested and how much). Some providers are outside your country; we use them under contracts that protect your data.')}</P></div>
      </Block>

      <Block title={t('How we protect it')}>
        <List
          items={[
            t('All traffic is encrypted (HTTPS). Passwords are hashed; bank access tokens are encrypted.'),
            t('Identity documents are visible only to you and to our compliance staff.'),
            t('Access by staff is limited to what their role needs, and important actions are recorded in an audit log.'),
          ]}
        />
      </Block>

      <Block title={t('How long we keep it')}>
        <P>{t('We keep your data while you have an account. Identity, investment and payment records are kept for as long as anti-money-laundering and financial record laws require after your account closes (usually at least five years). Other data is deleted or anonymised when no longer needed.')}</P>
      </Block>

      <Block title={t('Cookies and storage')}>
        <P>{t('We use one essential cookie to keep you signed in, and your browser stores small preferences such as your currency. If analytics are switched on for the site, analytics cookies are used to understand how the site is used.')}</P>
      </Block>

      <Block title={t('Your rights')}>
        <P>{t('You can ask for a copy of your data, ask us to correct it, ask us to delete it (except what the law requires us to keep), object to some uses, and change your notification choices at any time in your account. You can also complain to your data protection authority.')}</P>
      </Block>

      <Block title={t('Contact')}>
        <P>
          {rich(t('For any request about your personal data, write to {compliance}. General questions: {general}.'), {
            compliance: <a href={`mailto:${contactEmail('compliance')}`} className="underline">{contactEmail('compliance')}</a>,
            general: <a href={`mailto:${contactEmail('general')}`} className="underline">{contactEmail('general')}</a>,
          })}{' '}
          3JN CrowdFunding, Av du port N°17, immeuble SNCC, 1ère Niveau, Kinshasa, Commune de la Gombe, DR Congo.
        </P>
      </Block>
    </ContentPage>
  );
}
