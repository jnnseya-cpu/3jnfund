'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CurrencyPicker } from '@/lib/currency';

const links = [
  { href: '/projects', label: 'Opportunities' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/signup?role=owner', label: 'Raise capital' },
  { href: '/learn', label: 'Learn' },
];

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn('flex items-baseline gap-2', className)} aria-label="3JN Fund home">
      <span className="font-display text-[1.6rem] leading-none">3JN</span>
      <span className="text-grad text-[0.7rem] font-extrabold uppercase tracking-[0.3em]">Fund</span>
    </Link>
  );
}

export function LuxNav() {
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
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-6 md:flex">
          <CurrencyPicker compact />
          <Link href="/login" className="text-[0.9rem] font-semibold text-[hsl(var(--lux-text)/0.75)] hover:text-white">
            Sign in
          </Link>
          <Link href="/signup" className="btn-gold !h-10 !px-5 !text-[0.85rem]">
            Get started
          </Link>
        </div>

        <button
          className="md:hidden p-2 -mr-2"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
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
                {l.label}
              </Link>
            ))}
          </nav>
          <CurrencyPicker className="mt-6" />
          <div className="mt-6 flex gap-3">
            <Link href="/login" className="btn-ghost flex-1 justify-center">Sign in</Link>
            <Link href="/signup" className="btn-gold flex-1 justify-center">Get started</Link>
          </div>
        </div>
      )}
    </header>
  );
}
