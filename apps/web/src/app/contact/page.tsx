import type { Metadata } from 'next';
import { Mail, MapPin, Phone } from 'lucide-react';
import { CONTACTS } from '@3jn/shared/site';
import { Block, ContentPage } from '@/components/landing/content-page';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/contact' },
    title: t('Contact | 3JN Fund'),
    description: t('Contact 3JN Fund: investors, founders, support, compliance, partners and press.'),
  };
}

export default async function ContactPage() {
  const t = await getT();
  return (
    <ContentPage eyebrow={t('Contact')} title={t('Talk to us.')} intro={t('Write to the team that can help fastest. We usually reply within one working day.')}>
      <Block title={t('Email')}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CONTACTS.map((c) => (
            <a key={c.key} href={`mailto:${c.email}`} className="panel block p-5 transition-colors hover:border-white/30">
              <p className="flex items-center gap-2 font-bold"><Mail size={16} className="text-[#d9c99f]" />{t(c.label)}</p>
              <p className="mt-1 break-all text-sm text-[#d9c99f]">{c.email}</p>
              <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">{t(c.for)}</p>
            </a>
          ))}
        </div>
      </Block>

      <Block title={t('Office and phone')}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><MapPin size={16} className="text-[#d9c99f]" />{t('Address')}</p>
            <address className="mt-2 not-italic leading-relaxed text-[hsl(var(--lux-muted))]">
              3JN CrowdFunding C/S GPS Smart<br />
              Av du port N°17 immeuble SNCC, 1ère Niveau<br />
              Kinshasa, Commune de la Gombe<br />
              {t('DR Congo')}
            </address>
          </div>
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><Phone size={16} className="text-[#d9c99f]" />{t('Phone')}</p>
            <p className="mt-2 leading-relaxed text-[hsl(var(--lux-muted))]">
              <a href="tel:+447493216101" className="hover:text-white">+44 (0) 7493 216101</a><br />
              <a href="tel:+243818112309" className="hover:text-white">+243 (0) 818 112309</a>
            </p>
          </div>
        </div>
      </Block>
    </ContentPage>
  );
}
