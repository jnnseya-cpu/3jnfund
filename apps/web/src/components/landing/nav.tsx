'use client';

import { InstallApp } from '@/components/install-app';
import { Logo } from '@/components/brand/logo';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CurrencyPicker } from '@/lib/currency';
import { LanguagePicker, useT } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

const links = [
  { href: '/projects', label: 'Opportunities' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/signup?role=owner', label: 'Raise capital' },
  { href: '/learn', label: 'Learn' },
];

/** The brand logo (ring mark and wordmark). */
export function Wordmark({ className }: { className?: string }) {
  return <Logo className={className} />;
}

export function LuxNav() {
  const t = useT();
  // Signed-in visitors see their dashboard, not "Sign in" (also after pressing Back from the dashboard).
  const { user, loading } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-[background,border-color,backdrop-filter] duration-500 border-b',
        scrolled || open
          ? 'bg-[hsl(var(--lux-ink)/0.82)] backdrop-blur-xl hairline'
          : 'bg-transparent border-transparent'
      )}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
        <Wordmark />

        <nav className="hidden items-center gap-10 md:flex" aria-label="Main">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[0.9rem] font-semibold text-[hsl(var(--lux-text)/0.75)] transition-colors hover:text-white"
            >
              {t(l.label)}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-4 md:flex">
          <InstallApp label={false} />
          <LanguagePicker compact />
          <CurrencyPicker compact />
          {user ? (
            <Link href="/dashboard" className="btn-gold !h-10 !px-5 !text-[0.85rem]">
              {t('My dashboard')}
            </Link>
          ) : (
            <>
              <Link href="/login" className={cn('text-[0.9rem] font-semibold text-[hsl(var(--lux-text)/0.75)] hover:text-white', loading && 'invisible')}>
                {t('Sign in')}
              </Link>
              <Link href="/signup" className={cn('btn-gold !h-10 !px-5 !text-[0.85rem]', loading && 'invisible')}>
                {t('Get started')}
              </Link>
            </>
          )}
        </div>

        <button
          className="md:hidden p-2 -mr-2"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? t('Close menu') : t('Open menu')}
          aria-expanded={open}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t hairline px-6 pb-8 pt-4">
          <nav className="flex flex-col" aria-label="Mobile">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="font-display py-3 text-2xl border-b hairline">
                {t(l.label)}
              </Link>
            ))}
          </nav>
          <InstallApp className="mt-6 -ml-3" />
          <LanguagePicker className="mt-4" />
          <CurrencyPicker className="mt-4" />
          <div className="mt-6 flex gap-3">
            {user ? (
              <Link href="/dashboard" className="btn-gold flex-1 justify-center">{t('My dashboard')}</Link>
            ) : (
              <>
                <Link href="/login" className="btn-ghost flex-1 justify-center">{t('Sign in')}</Link>
                <Link href="/signup" className="btn-gold flex-1 justify-center">{t('Get started')}</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
