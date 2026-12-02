import type { Lang } from '@3jn/shared/i18n';
import { fr } from './fr';

const DICTS: Record<Lang, Record<string, string>> = { en: {}, fr };

/** English text is the key. Missing translations fall back to English. `{name}` placeholders are filled from vars. */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  const out = DICTS[lang]?.[text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : out;
}
