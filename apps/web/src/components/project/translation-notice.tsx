'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Languages, Loader2 } from 'lucide-react';
import { LANGS } from '@3jn/shared/i18n';
import { useT } from '@/lib/i18n';

type Translation = { lang: string; status: 'READY' | 'PENDING' | 'SAME' | 'FAILED'; from: string | null; progress?: { done: number; total: number } } | null | undefined;

const ENGLISH_NAMES: Record<string, string> = { en: 'English', fr: 'French', es: 'Spanish', pt: 'Portuguese', sw: 'Swahili', ar: 'Arabic' };

/**
 * Tells the reader the raise was translated for them by AI (and that the founder's original is the official
 * version), lets them read the original, and shows the translation as soon as it is ready.
 */
export function TranslationNotice({ slug, translation, original, lang }: { slug: string; translation: Translation; original: boolean; lang: string }) {
  const t = useT();
  const router = useRouter();
  const pending = !original && translation?.status === 'PENDING';
  const shown = translation?.progress?.done ?? 0;

  // Checks on the translation and shows each new part as it arrives (a long raise is translated in parts).
  useEffect(() => {
    if (!pending) return;
    let alive = true;
    let tries = 0;
    const id = window.setInterval(async () => {
      if (++tries > 225) return window.clearInterval(id); // about 15 minutes
      try {
        const res = await fetch(`/api/v1/projects/${encodeURIComponent(slug)}/translation?lang=${lang}`, { cache: 'no-store' });
        const body = res.ok ? ((await res.json()) as { translation: Translation }) : null;
        const now = body?.translation;
        if (!alive || !now) return;
        if (now.status !== 'PENDING' || (now.progress?.done ?? 0) > shown) {
          window.clearInterval(id);
          router.refresh();
        }
      } catch {
        // offline for a moment: keep checking
      }
    }, 4000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [pending, shown, slug, lang, router]);

  const from = translation?.from ? t(ENGLISH_NAMES[translation.from] ?? translation.from) : null;
  const here = LANGS.find((l) => l.code === lang)?.label ?? lang;

  if (original) {
    return (
      <Notice>
        {t("You are reading the founder's original text.")}{' '}
        <Link href={`/projects/${slug}`} className="font-semibold underline">{t('Show it in {language}', { language: here })}</Link>
      </Notice>
    );
  }
  if (!translation || translation.status === 'SAME') return null;
  if (translation.status === 'PENDING') {
    return (
      <Notice icon={<Loader2 size={15} className="animate-spin" aria-hidden />}>
        {t('Translating this raise into {language} for you… it appears here in a moment.', { language: here })}
        {translation.progress && translation.progress.total > 0 && (
          <> {t('{percent}% translated so far.', { percent: Math.round((translation.progress.done / translation.progress.total) * 100) })}</>
        )}
      </Notice>
    );
  }
  if (translation.status === 'FAILED') return <Notice>{t('The automatic translation is not available right now. Please try again later.')}</Notice>;
  return (
    <Notice>
      {from ? t('Translated automatically by AI from {language}.', { language: from }) : t('Translated automatically by AI.')}{' '}
      {t("The founder's original text is the official version.")}{' '}
      <Link href={`/projects/${slug}?original=1`} className="font-semibold underline">{t('Show original')}</Link>
    </Notice>
  );
}

function Notice({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <p className="mt-5 inline-flex max-w-3xl items-start gap-2 rounded-2xl bg-black/50 px-4 py-2.5 text-sm text-[hsl(var(--lux-text)/0.9)] backdrop-blur">
      <span className="mt-0.5 shrink-0">{icon ?? <Languages size={15} aria-hidden />}</span>
      <span>{children}</span>
    </p>
  );
}
