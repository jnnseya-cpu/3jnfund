import { route, json } from '@3jn/backend/http';
import { humanCheckConfig } from '@3jn/backend/human-check';

export const dynamic = 'force-dynamic';

/** Which "I am human" widget the sign-up, sign-in and reset forms show, with its public site key (never the secret). */
export const GET = route(async () => {
  const c = humanCheckConfig();
  return json(c ? { provider: c.provider, siteKey: c.siteKey } : { provider: null, siteKey: null });
});
