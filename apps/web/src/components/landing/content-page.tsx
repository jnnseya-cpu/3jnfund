import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LuxNav } from './nav';
import { LuxFooter } from './sections';
import { Concierge } from '@/components/concierge';
import { cn } from '@/lib/utils';
import { getLang, getT } from '@/lib/i18n-server';

/** Shared shell for public information pages: same look as the landing page, readable on phones. */
export function ContentPage({ eyebrow, title, intro, children }: { eyebrow: string; title: ReactNode; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="lux min-h-screen">
      <LuxNav />
      <header className="glow relative overflow-hidden border-b hairline">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-12 pt-28 sm:px-6 sm:pb-16 sm:pt-36 lg:px-10">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="font-display mt-3 text-[2.4rem] leading-[1.02] sm:text-6xl">{title}</h1>
          {intro && <div className="mt-5 max-w-2xl text-lg leading-relaxed text-[hsl(var(--lux-muted))]">{intro}</div>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl space-y-14 px-5 py-12 sm:space-y-20 sm:px-6 sm:py-16 lg:px-10">{children}</main>
      <LuxFooter />
      <Concierge />
    </div>
  );
}

export function Block({ id, title, intro, children, className }: { id?: string; title: ReactNode; intro?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-24', className)}>
      <h2 className="font-display text-3xl leading-tight sm:text-4xl">{title}</h2>
      {intro && <p className="mt-3 max-w-2xl leading-relaxed text-[hsl(var(--lux-muted))]">{intro}</p>}
      {children && <div className="mt-6">{children}</div>}
    </section>
  );
}

/** Numbered steps: one column on phones, two on wider screens. */
export function Steps({ items, color = 'var(--viz-1)' }: { items: { title: string; body: ReactNode }[]; color?: string }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      {items.map((s, i) => (
        <li key={s.title} className="panel flex gap-4 p-5">
          <span className="tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-[#0a0f1e]" style={{ background: color }}>{i + 1}</span>
          <div className="min-w-0">
            <p className="font-bold">{s.title}</p>
            <div className="mt-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{s.body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Label / value rows, for worked examples. The last row is the total. */
export function Sum({ title, rows, note }: { title: string; rows: [string, string][]; note?: string }) {
  return (
    <div className="panel p-5">
      <p className="font-bold">{title}</p>
      <dl className="tnum mt-3 space-y-2 text-sm">
        {rows.map(([k, v], i) => (
          <div key={k} className={cn('flex justify-between gap-4', i === rows.length - 1 && 'border-t hairline pt-2 text-base font-extrabold')}>
            <dt className={i === rows.length - 1 ? '' : 'text-[hsl(var(--lux-muted))]'}>{k}</dt>
            <dd className="whitespace-nowrap">{v}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-3 text-xs leading-relaxed text-[hsl(var(--lux-faint))]">{note}</p>}
    </div>
  );
}

/** Questions and answers. Also published to search engines as FAQ data (plain-text answers, or `text`). */
export function Faq({ items }: { items: { q: string; a: ReactNode; text?: string }[] }) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items
      .map((f) => ({ q: f.q, text: f.text ?? (typeof f.a === 'string' ? f.a : '') }))
      .filter((f) => f.text)
      .map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.text } })),
  };
  return (
    <>
      {ld.mainEntity.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />}
    <div className="divide-y divide-white/10 rounded-2xl border hairline">
      {items.map((f) => (
        <details key={f.q} className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
            {f.q}
            <span className="text-xl text-[hsl(var(--lux-muted))] transition-transform group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <div className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{f.a}</div>
        </details>
      ))}
    </div>
    </>
  );
}

export async function CallToAction() {
  const t = await getT();
  return (
    <section className="panel flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div>
        <p className="font-display text-2xl sm:text-3xl">{t('Ready to start?')}</p>
        <p className="mt-1 text-[hsl(var(--lux-muted))]">{t('Create a free account. Identity checks take about two minutes.')}</p>
      </div>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link href="/projects" className="btn-gold justify-center">{t('Browse opportunities')} <ArrowRight size={16} /></Link>
        <Link href="/signup?role=owner" className="btn-ghost justify-center">{t('Raise capital')}</Link>
      </div>
    </section>
  );
}

/**
 * Shown at the top of a translated legal page (Terms, Privacy, Risk warning, Fees).
 * The English text is the binding version; nothing is shown to English readers.
 */
export async function TranslationNotice() {
  if ((await getLang()) === 'en') return null;
  const t = await getT();
  return (
    <p className="rounded-xl border hairline bg-white/[0.03] p-4 text-sm text-[hsl(var(--lux-muted))]">
      {t('This translation is provided for convenience. If it differs from the English version, the English version applies.')}
    </p>
  );
}
