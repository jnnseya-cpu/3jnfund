import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { decryptToken, plaid, plaidCountryCode, PlaidError } from '@3jn/backend/plaid';
import { requirePlaid } from '@3jn/backend/bank';

const body = z.object({ reconnectId: z.string().uuid().optional() });

/** A short-lived token that opens Plaid Link in the browser (or reconnects an existing link). */
export const POST = route(async (req) => {
  requirePlaid();
  const user = await requireUser();
  await rateLimit(`plaid-link:${user.id}`, 20, 60 * 60_000);
  const { reconnectId } = await readJson(req, body);
  const country = plaidCountryCode(user.country);
  if (!country) throw new ApiError(400, 'Bank linking is not available in your country yet.', 'PLAID_COUNTRY');

  let accessToken: string | undefined;
  if (reconnectId) {
    const [link] = await getDb().select().from(schema.bankLinks).where(and(eq(schema.bankLinks.id, reconnectId), eq(schema.bankLinks.userId, user.id)));
    if (!link || link.status === 'REVOKED') throw new ApiError(404, 'Bank link not found.');
    accessToken = decryptToken(link.accessTokenEnc);
  }
  try {
    const r = await plaid.linkToken({ userId: user.id, countryCode: country, webhook: `${siteUrl()}/api/v1/bank/webhook`, accessToken });
    return json({ linkToken: r.link_token, expiration: r.expiration });
  } catch (e) {
    if (e instanceof PlaidError) throw new ApiError(e.status, e.message, e.code);
    throw e;
  }
});
