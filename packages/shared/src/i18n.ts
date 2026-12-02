/**
 * Languages the site speaks. The visitor's device language picks one automatically
 * (browser Accept-Language, or navigator.languages); a choice made in the language
 * picker is remembered in the `jn_lang` cookie and wins from then on.
 */
export const LANGS = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'fr', label: 'Français', short: 'FR' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];
export const DEFAULT_LANG: Lang = 'en';
export const LANG_COOKIE = 'jn_lang';

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && LANGS.some((l) => l.code === v);

/** Picks the best supported language from an Accept-Language header or a list such as navigator.languages. */
export function pickLang(pref: string | readonly string[] | null | undefined): Lang {
  if (!pref) return DEFAULT_LANG;
  const list = typeof pref === 'string'
    ? pref
        .split(',')
        .map((part, i) => {
          const [tag, ...params] = part.trim().split(';');
          const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
          return { tag: tag.trim(), q: q ? Number(q.slice(2)) || 0 : 1, i };
        })
        .filter((x) => x.tag && x.q > 0)
        .sort((a, b) => b.q - a.q || a.i - b.i)
        .map((x) => x.tag)
    : [...pref];
  for (const tag of list) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return DEFAULT_LANG;
}
