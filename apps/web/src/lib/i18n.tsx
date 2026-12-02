'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Languages } from 'lucide-react';
import { LANGS, LANG_COOKIE, dirOf, isLang, pickLang, type Lang } from '@3jn/shared/i18n';
import { translate } from '@/i18n/translate';
import { cn } from '@/lib/utils';

type Vars = Record<string, string | number>;
type I18nValue = { lang: Lang; setLang: (l: Lang) => void; t: (text: string, vars?: Vars) => string };

const I18nContext = createContext<I18nValue>({ lang: 'en', setLang: () => undefined, t: (s, v) => translate('en', s, v) });

const hasCookie = () => typeof document !== 'undefined' && document.cookie.split('; ').some((c) => c.startsWith(`${LANG_COOKIE}=`));
const saveCookie = (l: Lang) => {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
};

/**
 * The page language. The server picks it from the cookie or the device's language
 * (Accept-Language). If no choice was made yet and the device prefers another supported
 * language (some in-app browsers send no header), we switch once and remember it.
 */
export function I18nProvider({ lang: initial, children }: { lang: Lang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initial);

  useEffect(() => setLangState(initial), [initial]);

  const setLang = useCallback(
    (l: Lang) => {
      if (!isLang(l)) return;
      saveCookie(l);
      setLangState(l);
      document.documentElement.lang = l;
      document.documentElement.dir = dirOf(l);
      router.refresh(); // server-rendered text follows
      // Signed in: emails and notices switch too (signed out, this is simply refused).
      fetch('/api/v1/user/profile', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ preferredLanguage: l }), credentials: 'same-origin' }).catch(() => undefined);
    },
    [router]
  );

  useEffect(() => {
    if (hasCookie()) return;
    const device = pickLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
    if (device !== initial) setLang(device);
    else saveCookie(device);
  }, [initial, setLang]);

  const value = useMemo<I18nValue>(() => ({ lang, setLang, t: (s, v) => translate(lang, s, v) }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
/** `const t = useT(); t('Sign in')` — English text is the key; missing translations show English. */
export const useT = () => useContext(I18nContext).t;

export function LanguagePicker({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className={cn('relative inline-flex items-center gap-2 text-sm', className)}>
      {!compact && <span className="text-[hsl(var(--lux-muted))]">{t('Language')}</span>}
      {!compact && <Languages size={15} className="pointer-events-none text-[hsl(var(--lux-muted))]" aria-hidden />}
      <select
        aria-label={t('Language')}
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        // Explicit colours: some page styles give native selects a light background.
        style={{ backgroundColor: 'hsl(var(--lux-ink-2))', color: '#fff', colorScheme: 'dark' }}
        className="h-9 rounded-full border hairline px-3 text-sm font-semibold"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>{compact ? l.short : l.label}</option>
        ))}
      </select>
    </label>
  );
}
