'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Link2, Mail, MessageCircle, Send, Share2 } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type Props = { slug: string; title: string; className?: string; compact?: boolean };

/**
 * Lets a founder (or anyone on the raise page) share a public raise: the phone's own share sheet where there is
 * one, plus WhatsApp, Facebook, LinkedIn, X, Telegram, email and a copied link. Each link is tagged with where it
 * was shared, so the founder can see which channel brings investors.
 */
export function ShareRaise({ slug, title, className, compact }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canNative, setCanNative] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setCanNative(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const link = (source: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/projects/${slug}?utm_source=${source}&utm_medium=share`;
  };
  const message = t('{title} is raising money on 3JN Fund. Take a look:', { title });
  const enc = encodeURIComponent;
  const channels: { key: string; label: string; icon: React.ReactNode; href: (url: string) => string }[] = [
    { key: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle size={16} />, href: (u) => `https://wa.me/?text=${enc(`${message} ${u}`)}` },
    { key: 'facebook', label: 'Facebook', icon: <span className="text-sm font-black">f</span>, href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
    { key: 'linkedin', label: 'LinkedIn', icon: <span className="text-xs font-black">in</span>, href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
    { key: 'x', label: 'X', icon: <span className="text-sm font-black">𝕏</span>, href: (u) => `https://twitter.com/intent/tweet?text=${enc(message)}&url=${enc(u)}` },
    { key: 'telegram', label: 'Telegram', icon: <Send size={16} />, href: (u) => `https://t.me/share/url?url=${enc(u)}&text=${enc(message)}` },
    { key: 'sms', label: t('Text message'), icon: <MessageCircle size={16} />, href: (u) => `sms:?&body=${enc(`${message} ${u}`)}` },
    { key: 'email', label: t('Email'), icon: <Mail size={16} />, href: (u) => `mailto:?subject=${enc(title)}&body=${enc(`${message}\n\n${u}`)}` },
  ];

  async function native() {
    try {
      await navigator.share({ title, text: message, url: link('device') });
      setOpen(false);
    } catch {
      // Cancelled by the person: nothing to do.
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link('copy'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t('Copy this link'), link('copy'));
    }
  }

  return (
    <div ref={box} className={cn('relative inline-block', className)}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={cn('btn-ghost inline-flex items-center gap-2', compact ? '!h-9 !px-4 !text-sm' : '')}>
        <Share2 size={15} aria-hidden /> {t('Share')}
      </button>
      {open && (
        <div role="menu" className="fixed inset-x-4 bottom-4 z-[60] rounded-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:mt-2 sm:w-64 bg-[hsl(var(--lux-ink))] p-2 shadow-2xl ring-1 ring-white/10">
          <p className="px-3 pb-2 pt-1 text-xs text-[hsl(var(--lux-muted))]">{t('Share this raise')}</p>
          {canNative && (
            <button type="button" role="menuitem" onClick={native} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/5">
              <Share2 size={16} aria-hidden /> {t('Share from this device')}
            </button>
          )}
          {channels.map((c) => (
            <a key={c.key} role="menuitem" href={c.href(link(c.key))} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5">
              <span className="flex w-4 justify-center" aria-hidden>{c.icon}</span> {c.label}
            </a>
          ))}
          <button type="button" role="menuitem" onClick={copy} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/5">
            {copied ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />} {copied ? t('Link copied') : t('Copy link')}
          </button>
        </div>
      )}
    </div>
  );
}
