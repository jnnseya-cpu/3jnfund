import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { isStripeConfigured } from './stripe';
import { emailEnabled, emailProvider } from './email';
import { providerEnabled } from './mobile-money';
import { plaidEnabled } from './plaid';
import { channelStatus } from './comms';
import { humanCheckStatus } from './human-check';
import { errorWatchStatus } from './error-watch';

/** Platform switches staff can change (stored in settings under "platform"). */
export type PlatformControls = { investmentsPaused: boolean; pauseMessage: string };
const DEFAULTS: PlatformControls = { investmentsPaused: false, pauseMessage: '' };

let cache: { at: number; value: PlatformControls } | null = null;

export async function platformControls(): Promise<PlatformControls> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'platform'));
  const value = { ...DEFAULTS, ...((row?.value as Partial<PlatformControls>) ?? {}) };
  cache = { at: Date.now(), value };
  return value;
}

export async function setPlatformControls(next: PlatformControls, by: string) {
  await getDb()
    .insert(schema.settings)
    .values({ key: 'platform', value: next, updatedBy: by })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedBy: by, updatedAt: new Date() } });
  cache = null;
}

/** Refuses new investments while staff have paused them. */
export async function assertInvestmentsOpen() {
  const c = await platformControls();
  if (c.investmentsPaused) throw new ApiError(503, c.pauseMessage || 'New investments are paused for a short while. Please try again later.', 'INVESTMENTS_PAUSED');
}

/** What is set up, read from the server's settings (never the secret values). */
export function integrationStatus() {
  const comms = channelStatus();
  const has = (k: string) => Boolean(process.env[k]);
  return [
    { area: 'Payments', name: 'Card payments (Stripe)', on: isStripeConfigured(), detail: has('STRIPE_WEBHOOK_SECRET') ? 'Webhook secret set' : 'Add STRIPE_WEBHOOK_SECRET so payments confirm', settings: 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_CONNECT_WEBHOOK_SECRET' },
    { area: 'Payments', name: 'Mobile money (BitriPay)', on: providerEnabled('bitripay'), detail: has('BITRIPAY_WEBHOOK_SECRET') ? 'Webhook secret set' : 'Optional', settings: 'BITRIPAY_SECRET_KEY, BITRIPAY_WEBHOOK_SECRET' },
    { area: 'Payments', name: 'Mobile money (KODA)', on: providerEnabled('koda'), detail: has('KODA_WEBHOOK_SECRET') ? 'Webhook secret set' : 'Optional', settings: 'KODA_SECRET_KEY, KODA_WEBHOOK_SECRET' },
    { area: 'Payments', name: 'Simulated payments (testing only)', on: process.env.PAYMENTS_SIMULATE === 'true', detail: 'Ignored once a real payment method is set up. Remove before taking real money.', settings: 'PAYMENTS_SIMULATE' },
    { area: 'Security', name: 'Bot check ("I am human")', ...humanCheckStatus(), settings: 'TURNSTILE_SECRET_KEY + TURNSTILE_SITE_KEY (Cloudflare, recommended), or RECAPTCHA_SECRET_KEY + RECAPTCHA_SITE_KEY, or HCAPTCHA_SECRET_KEY + HCAPTCHA_SITE_KEY' },
    { area: 'Security', name: 'Two-step sign-in for staff', on: process.env.STAFF_2FA_REQUIRED !== 'false', detail: process.env.STAFF_2FA_REQUIRED !== 'false' ? 'Staff tools need a code from an authenticator app' : 'Turned off: staff sign in with a password alone', settings: 'STAFF_2FA_REQUIRED (on unless set to false), TOTP_ENCRYPTION_KEY' },
    { area: 'Security', name: 'Automatic bug reports', on: errorWatchStatus().issues, detail: errorWatchStatus().issues ? `Errors are filed as GitHub issues in ${errorWatchStatus().repo}${errorWatchStatus().autofix ? '; server errors get an auto-fix pull request' : ''}` : 'Errors are recorded on the Errors page; add a GitHub token to file them as issues', settings: 'GITHUB_ISSUES_TOKEN (fine-grained token, Issues: read and write), GITHUB_REPO (optional on Vercel), ERROR_AUTOFIX' },
    { area: 'Security', name: 'Email confirmation', on: emailEnabled(), detail: emailEnabled() ? 'New accounts confirm their email before submitting a raise or investing' : 'Needs email to be set up', settings: 'Uses the email settings' },
    { area: 'Messages', name: 'Email', on: emailEnabled(), detail: emailProvider() === 'smtp' ? `SMTP ${process.env.SMTP_HOST}` : emailProvider() ?? 'Not set up', settings: 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM' },
    { area: 'Messages', name: 'SMS', on: comms.sms.wired, detail: 'Twilio', settings: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM' },
    { area: 'Messages', name: 'WhatsApp', on: comms.whatsapp.wired, detail: 'Twilio', settings: 'TWILIO_WHATSAPP_FROM' },
    { area: 'AI', name: 'Claude (Anthropic)', on: has('ANTHROPIC_API_KEY'), detail: 'Models and order: AI Control Centre', settings: 'ANTHROPIC_API_KEY' },
    { area: 'AI', name: 'ChatGPT (OpenAI)', on: has('OPENAI_API_KEY'), detail: 'Models and order: AI Control Centre', settings: 'OPENAI_API_KEY' },
    { area: 'AI', name: 'Gemini (Google)', on: has('GEMINI_API_KEY') || has('GOOGLE_GENAI_API_KEY'), detail: 'Models and order: AI Control Centre', settings: 'GEMINI_API_KEY' },
    { area: 'Partners', name: 'Niche Finder hand-off', on: Boolean(process.env.NICHEFINDER_API_KEY), detail: 'Funded founders can carry their raise over to nichefinderhq.com; Niche Finder reads it with this shared key.', settings: 'NICHEFINDER_API_KEY (the same secret on Niche Finder), NICHEFINDER_URL (optional)' },
    { area: 'Banking', name: 'Bank linking (Plaid)', on: plaidEnabled(), detail: `Environment: ${process.env.PLAID_ENV ?? 'sandbox'}`, settings: 'PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV' },
    { area: 'Operations', name: 'Scheduled job (closes raises, payouts, refunds)', on: has('CRON_SECRET'), detail: 'Runs daily on Vercel', settings: 'CRON_SECRET' },
    { area: 'Operations', name: 'Exchange rates for local equivalents', on: true, detail: process.env.FX_RATES_URL ? 'Custom source' : 'open.er-api.com (default)', settings: 'FX_RATES_URL' },
  ];
}
