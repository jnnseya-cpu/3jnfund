import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, Eye, KeyRound, Lock, RotateCcw, Scale, ShieldCheck, Smartphone } from 'lucide-react';
import { contactEmail } from '@3jn/shared/site';
import { Block, CallToAction, ContentPage } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/security' },
    title: t('Security | 3JN Fund'),
    description: t('How 3JN Fund protects your account, your money and your documents: identity checks, two-step sign-in, payments confirmed with the provider, and people in charge of every key decision.'),
  };
}

const ACCOUNT: [typeof Lock, string, string][] = [
  [KeyRound, 'Passwords never stored', 'We keep only a strong one-way fingerprint of your password, so no one at 3JN Fund can read it.'],
  [Smartphone, 'Two-step sign-in', 'Add a code from an authenticator app to every sign-in, in your account settings. It is required for every member of staff.'],
  [Lock, 'Guarded sign-in', 'Repeated wrong passwords are blocked, sessions end on their own, and a password reset signs out every device.'],
  [ShieldCheck, 'Encrypted connections', 'Every page and payment travels over an encrypted connection, enforced by your browser.'],
];

const MONEY: [typeof Lock, string, string][] = [
  [BadgeCheck, 'Identity checks first', 'Every investor and founder is identity-checked before any money moves.'],
  [Lock, 'Card details stay with Stripe', 'Card payments run through Stripe, and mobile money through licensed providers where available. We never see or store your card number.'],
  [Eye, 'Every payment confirmed at the source', 'A payment counts only once we have confirmed the full amount directly with the payment provider. A raise can never take more than its target.'],
  [RotateCcw, 'All or nothing', 'If a raise misses its goal or is withdrawn, every investor is refunded in full, including the 2% fee.'],
];

const PEOPLE: [typeof Lock, string, string][] = [
  [Scale, 'Two people for key decisions', 'AI agents check documents and listings, but approving an identity or putting a raise live is always confirmed by a person. No one can review their own raise, and founders can never approve their own revenue figures.'],
  [Eye, 'Documents seen only by the team that needs them', 'Identity documents are open only to compliance staff, and every time staff open one it is recorded.'],
];

function Grid({ items }: { items: [typeof Lock, string, string][] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map(([Icon, title, body]) => (
        <div key={title} className="panel p-5">
          <Icon size={20} className="text-[#d9c99f]" />
          <p className="mt-3 font-bold">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{body}</p>
        </div>
      ))}
    </div>
  );
}

export default async function SecurityPage() {
  const t = await getT();
  const tr = (xs: [typeof Lock, string, string][]) => xs.map(([i, a, b]) => [i, t(a), t(b)] as [typeof Lock, string, string]);
  const email = contactEmail('support');
  return (
    <ContentPage
      eyebrow={t('Security')}
      title={t('Your money and your data, protected.')}
      intro={t('How we protect your account, every payment and your documents, and how to tell us if you find a problem.')}
    >
      <Block title={t('Your account')}><Grid items={tr(ACCOUNT)} /></Block>
      <Block title={t('Your money')}><Grid items={tr(MONEY)} /></Block>
      <Block title={t('People in charge')}><Grid items={tr(PEOPLE)} /></Block>
      <Block title={t('Keep yourself safe')}>
        <ul className="space-y-2 text-[hsl(var(--lux-text)/0.86)]">
          <li>• {t('Turn on two-step sign-in in your account settings.')}</li>
          <li>• {t('3JN Fund will never ask for your password or a sign-in code by phone, email or message.')}</li>
          <li>• {t('Only pay through the 3JN Fund website. We never ask you to send money to a person or a private account.')}</li>
          <li>• {t('No one can promise you returns. If someone does, be careful and tell us.')}</li>
        </ul>
      </Block>
      <Block title={t('Found a security problem?')} intro={t('Tell us privately and we will look into it straight away. Please do not access other people\'s data or disrupt the service while testing.')}>
        <a href={`mailto:${email}?subject=Security`} className="btn-ghost inline-flex">{email}</a>
        <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">{t('Investing still carries risk: security protects your account, not the outcome of an investment.')} <Link href="/risks" className="text-[#d9c99f] underline">{t('Read the risk warning')}</Link>.</p>
      </Block>
      <CallToAction />
    </ContentPage>
  );
}
