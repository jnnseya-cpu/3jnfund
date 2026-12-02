import 'server-only';
import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, isLang, pickLang, type Lang } from '@3jn/shared/i18n';
import { translate } from '@/i18n/translate';

/** The request's language: the visitor's saved choice, else their device language. */
export async function getLang(): Promise<Lang> {
  const saved = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(saved)) return saved;
  return pickLang((await headers()).get('accept-language'));
}

/** Translator for server components. */
export async function getT() {
  const lang = await getLang();
  return (text: string, vars?: Record<string, string | number>) => translate(lang, text, vars);
}
