import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { plaidCountryCode, plaidEnabled } from '@3jn/backend/plaid';
import { bankLinksFor, toPublicBankLink } from '@3jn/backend/bank';

export const dynamic = 'force-dynamic';

/** Whether bank linking is offered to this user, and their linked accounts. */
export const GET = route(async () => {
  const user = await requireUser();
  if (!plaidEnabled()) return json({ enabled: false, available: false, links: [] });
  const links = (await bankLinksFor(user.id)).filter((l) => l.status !== 'REVOKED').map(toPublicBankLink);
  return json({ enabled: true, available: Boolean(plaidCountryCode(user.country)), links });
});
