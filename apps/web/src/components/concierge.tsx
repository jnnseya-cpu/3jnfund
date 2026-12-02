'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ArrowUp, Loader2, MessageCircle, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

type Msg = { role: 'user' | 'assistant'; content: string; links?: { label: string; href: string }[] };

const STARTERS = ['What deals are open right now?', 'How do the fees work?', 'How do I raise money for my business?'];

/** Floating chat with the Support Concierge agent. Works for visitors and signed-in users. */
export function Concierge() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const { user, refreshUser } = useAuth();
  // What Ask AI costs this person: free to try without an account, then credits per answer.
  const [pricing, setPricing] = useState<{ signedIn: boolean; creditsPerAnswer?: number; signUpNeeded?: boolean } | null>(null);
  useEffect(() => {
    if (!open) return;
    fetch('/api/v1/assistant', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p && setPricing(p))
      .catch(() => undefined);
  }, [open, user?.id]);
  // On phones the button waits until the visitor scrolls, so it never covers a page's main buttons on arrival.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 160);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: 'user', content: message }]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/v1/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ message, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Out of free use, or out of credits: say so, with the way forward (sign up, or top up).
        if (data.details?.links) {
          setMessages((m) => [...m, { role: 'assistant', content: t(data.error), links: data.details.links.map((l: { label: string; href: string }) => ({ ...l, label: t(l.label) })) }]);
          if (data.code === 'SIGNUP_REQUIRED') setPricing((p) => (p ? { ...p, signUpNeeded: true } : p));
          return;
        }
        throw new Error(data.error ?? 'The assistant is unavailable right now.');
      }
      setMessages((m) => [...m, { role: 'assistant', content: data.answer, links: data.links }]);
      if (data.creditsCharged > 0) refreshUser().catch(() => undefined);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.') }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`lux-chat fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[60] font-sans transition-all duration-300 sm:bottom-5 sm:right-5 sm:translate-y-0 sm:opacity-100 ${open || scrolled ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0 sm:pointer-events-auto'}`}>
      {open && (
        <div
          role="dialog"
          aria-label={t('3JN Fund assistant')}
          className="mb-3 flex h-[min(620px,calc(100vh-110px))] w-[min(400px,calc(100vw-40px))] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0b1122]/95 text-[#eef1fb] shadow-[0_40px_120px_-30px_rgba(124,92,255,0.6)] backdrop-blur-xl"
        >
          <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(120deg,#f4ecd8,#d6c69d,#3fae6c)] text-[#0a0f1e]">
                <Sparkles size={16} />
              </span>
              <div>
                <p className="text-sm font-bold">3JN Concierge</p>
                <p className="text-xs text-[#9aa6c4]">
                  {!pricing
                    ? t('AI assistant · answers in seconds')
                    : pricing.signedIn
                      ? pricing.creditsPerAnswer
                        ? t('{n} AI credits per answer', { n: pricing.creditsPerAnswer })
                        : t('AI assistant · answers in seconds')
                      : t('Free to try, no account needed')}
                </p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-full p-1.5 text-[#9aa6c4] hover:bg-white/10 hover:text-white" aria-label={t('Close assistant')}>
              <X size={18} />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm leading-relaxed">
            {messages.length === 0 && (
              <div>
                <p className="text-[#c9d0e6]">{t('Hi! Ask me about open opportunities, fees, verification, or your own account.')}</p>
                <div className="mt-4 flex flex-col gap-2">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => send(t(s))} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-[#dfe4f5] transition-colors hover:border-white/25">
                      {t(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[88%] rounded-2xl px-4 py-3', m.role === 'user' ? 'bg-[#d9c99f] text-[#0a0f1e]' : 'bg-white/[0.06]')}>
                  {m.role === 'assistant' ? (
                    <div className="prose-chat space-y-2 [&_a]:text-[#d9c99f] [&_li]:ml-4 [&_ul]:list-disc">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  ) : (
                    m.content
                  )}
                  {m.links && m.links.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.links.map((l) => (
                        <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20">
                          {l.label} →
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-[#9aa6c4]">
                <Loader2 size={14} className="animate-spin" /> {t('Thinking…')}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-white/10 p-3"
          >
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] p-1.5 pl-4">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('Ask anything…')}
                aria-label={t('Message')}
                maxLength={2000}
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#6b7694] focus:outline-none"
              />
              <button type="submit" disabled={busy || !input.trim()} aria-label={t('Send')} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#0a0f1e] disabled:opacity-40">
                <ArrowUp size={16} />
              </button>
            </div>
            <p className="mt-2 px-1 text-[0.68rem] text-[#6b7694]">{t('AI answers can be wrong. This is information, not financial advice.')}</p>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t('Close assistant') : t('Open assistant')}
        className="ml-auto flex h-12 items-center justify-center gap-2 rounded-full bg-[linear-gradient(110deg,#e8dcbc,#d9c99f_50%,#3fae6c)] px-3.5 font-bold text-[#0a0f1e] shadow-[0_10px_30px_-10px_rgba(214,198,157,0.7)] sm:h-14 sm:px-5 sm:shadow-[0_15px_50px_-10px_rgba(214,198,157,0.8)] transition-transform hover:-translate-y-0.5"
      >
        {open ? <X size={20} /> : <MessageCircle size={20} />}
        <span className="hidden sm:inline">{open ? t('Close') : t('Ask AI')}</span>
      </button>
    </div>
  );
}
