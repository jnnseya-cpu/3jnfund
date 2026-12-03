import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { encryptToken, matchOwnership, plaid, PlaidError } from '@3jn/backend/plaid';
import { requirePlaid, toPublicBankLink } from '@3jn/backend/bank';

const body = z.object({
  publicToken: z.string().min(10).max(500),
  accountId: z.string().min(1).max(100),
  institution: z.object({ id: z.string().max(50).nullish(), name: z.string().max(200).nullish() }).nullish(),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to share your bank account details.' }) }),
});

/**
 * Finishes linking: swaps Plaid's one-time public token for an access token
 * (stored encrypted, never returned), reads the chosen account and checks that
 * the bank's account-holder name matches the user.
 */
export const POST = route(async (req) => {
  requirePlaid();
  const user = await requireUser();
  await rateLimit(`plaid-exchange:${user.id}`, 10, 60 * 60_000);
  const input = await readJson(req, body);
  try {
    const { access_token, item_id } = await plaid.exchange(input.publicToken);
    const { accounts, item } = await plaid.accounts(access_token);
    const account = accounts.find((a) => a.account_id === input.accountId);
    if (!account) throw new ApiError(400, 'That account was not shared. Please try again and choose one account.');
    const ownership = matchOwnership(user.name, await plaid.identity(access_token, account.account_id));

    const db = getDb();
    const values = {
      userId: user.id,
      itemId: item_id,
      accessTokenEnc: encryptToken(access_token),
      institutionId: item.institution_id ?? input.institution?.id ?? null,
      institutionName: input.institution?.name ?? null,
      accountId: account.account_id,
      accountName: account.name,
      accountMask: account.mask,
      accountType: account.type,
      accountSubtype: account.subtype,
      ownership,
      status: 'ACTIVE',
      consentAt: new Date(),
      updatedAt: new Date(),
    };
    // Reconnecting the same bank login updates the existing link.
    const [row] = await db
      .insert(schema.bankLinks)
      .values(values)
      .onConflictDoUpdate({ target: schema.bankLinks.itemId, set: values })
      .returning();
    // Only the newest link to the same account stays active.
    await db
      .update(schema.bankLinks)
      .set({ status: 'REVOKED', updatedAt: new Date() })
      .where(and(eq(schema.bankLinks.userId, user.id), eq(schema.bankLinks.accountId, account.account_id), eq(schema.bankLinks.status, 'ACTIVE')))
      .then(() => db.update(schema.bankLinks).set({ status: 'ACTIVE' }).where(eq(schema.bankLinks.id, row.id)));
    await audit({ actorId: user.id, action: 'bank.linked', entityType: 'bank_link', entityId: row.id, details: { institution: values.institutionName, mask: account.mask, ownership } });
    return json({ link: toPublicBankLink({ ...row, status: 'ACTIVE' }) }, 201);
  } catch (e) {
    if (e instanceof PlaidError) throw new ApiError(e.status, e.message, e.code);
    throw e;
  }
});
