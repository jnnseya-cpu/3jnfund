import 'server-only';
import { ApiError } from './http';

/**
 * "Are you human?" check on sign-up, sign-in and password reset, so bots cannot create accounts or try passwords.
 * It is on as soon as one provider has both keys in the hosting settings (Vercel):
 *   Cloudflare Turnstile (recommended, free): TURNSTILE_SECRET_KEY + TURNSTILE_SITE_KEY
 *   Google reCAPTCHA v2 ("I'm not a robot") or v3: RECAPTCHA_SECRET_KEY + RECAPTCHA_SITE_KEY
 *   hCaptcha: HCAPTCHA_SECRET_KEY + HCAPTCHA_SITE_KEY
 * The site keys may also be named with a NEXT_PUBLIC_ prefix. The site key is public (the browser shows the widget
 * with it); the secret key stays on the server, which asks the provider whether the answer is genuine.
 */
export type HumanCheckProvider = 'turnstile' | 'recaptcha' | 'hcaptcha';

const PROVIDERS: Record<HumanCheckProvider, { secret: string[]; site: string[]; verify: string }> = {
  turnstile: {
    secret: ['TURNSTILE_SECRET_KEY', 'CLOUDFLARE_TURNSTILE_SECRET_KEY'],
    site: ['TURNSTILE_SITE_KEY', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'CLOUDFLARE_TURNSTILE_SITE_KEY'],
    verify: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  },
  recaptcha: {
    secret: ['RECAPTCHA_SECRET_KEY', 'GOOGLE_RECAPTCHA_SECRET_KEY'],
    site: ['RECAPTCHA_SITE_KEY', 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY', 'GOOGLE_RECAPTCHA_SITE_KEY'],
    verify: 'https://www.google.com/recaptcha/api/siteverify',
  },
  hcaptcha: {
    secret: ['HCAPTCHA_SECRET_KEY', 'HCAPTCHA_SECRET'],
    site: ['HCAPTCHA_SITE_KEY', 'NEXT_PUBLIC_HCAPTCHA_SITE_KEY'],
    verify: 'https://api.hcaptcha.com/siteverify',
  },
};

const first = (names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean);

/** The provider in use, with its keys; null when the check is not set up. */
export function humanCheckConfig() {
  for (const [provider, p] of Object.entries(PROVIDERS) as [HumanCheckProvider, (typeof PROVIDERS)[HumanCheckProvider]][]) {
    const secret = first(p.secret);
    const siteKey = first(p.site);
    if (secret && siteKey) return { provider, siteKey, secret, verify: p.verify };
  }
  return null;
}

/** For the settings page: which keys are set, and what is missing. */
export function humanCheckStatus() {
  const on = humanCheckConfig();
  if (on) return { on: true, detail: `${on.provider === 'turnstile' ? 'Cloudflare Turnstile' : on.provider === 'recaptcha' ? 'Google reCAPTCHA' : 'hCaptcha'} on sign-up, sign-in and password reset` };
  const half = (Object.entries(PROVIDERS) as [HumanCheckProvider, (typeof PROVIDERS)[HumanCheckProvider]][]).find(([, p]) => first(p.secret) || first(p.site));
  if (half) {
    const [name, p] = half;
    const missing = first(p.secret) ? p.site[0] : p.secret[0];
    return { on: false, detail: `Only one ${name} key is set: add ${missing} too, then redeploy` };
  }
  return { on: false, detail: 'Not set up: bots can create accounts' };
}

/**
 * Refuses the request unless the browser passed the human check. Does nothing when the check is not set up
 * (local development and tests). If the provider cannot be reached, the person is asked to try again.
 */
export async function assertHuman(req: Request, token: string | null | undefined) {
  const c = humanCheckConfig();
  if (!c) return;
  if (!token) throw new ApiError(400, 'Please complete the "I am human" check.', 'HUMAN_CHECK_REQUIRED');
  const form = new URLSearchParams({ secret: c.secret, response: token.slice(0, 4096) });
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (ip) form.set('remoteip', ip);
  let result: { success?: boolean; score?: number } = {};
  try {
    const r = await fetch(c.verify, { method: 'POST', body: form, signal: AbortSignal.timeout(8000) });
    result = (await r.json()) as typeof result;
  } catch {
    throw new ApiError(503, 'The "I am human" check could not be confirmed. Please try again.', 'HUMAN_CHECK_UNAVAILABLE');
  }
  // reCAPTCHA v3 answers with a score (1 = human, 0 = bot) instead of a challenge.
  const ok = result.success === true && (typeof result.score !== 'number' || result.score >= 0.5);
  if (!ok) throw new ApiError(400, 'The "I am human" check did not pass. Please try it again.', 'HUMAN_CHECK_FAILED');
}
