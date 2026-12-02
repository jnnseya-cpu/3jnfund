import 'server-only';
import { LANG_COOKIE, isLang, pickLang, type Lang } from '@3jn/shared/i18n';

/** The language of this request: the visitor's saved choice, else their device language. */
export function requestLang(req: Request): Lang {
  return savedLang(req) ?? pickLang(req.headers.get('accept-language'));
}

/** The saved language choice only (null when the visitor never picked one). */
export function savedLang(req: Request): Lang | null {
  const cookie = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([a-z]{2})`).exec(req.headers.get('cookie') ?? '')?.[1];
  return isLang(cookie) ? cookie : null;
}
