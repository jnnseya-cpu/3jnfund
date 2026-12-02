import 'server-only';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { plaidEnabled } from './plaid';

type LinkRow = typeof schema.bankLinks.$inferSelect;

/** What the account holder and staff may see: never the access token or the full account number. */
export function toPublicBankLink(l: LinkRow) {
  return {
    id: l.id,
    institutionName: l.institutionName,
    accountName: l.accountName,
    accountMask: l.accountMask,
    accountType: l.accountSubtype || l.accountType,
    ownership: l.ownership as 'VERIFIED' | 'MISMATCH' | 'UNAVAILABLE',
    status: l.status as 'ACTIVE' | 'LOGIN_REQUIRED' | 'REVOKED',
    linkedAt: l.createdAt.toISOString(),
  };
}

export const bankLinksFor = (userId: string) =>
  getDb().select().from(schema.bankLinks).where(eq(schema.bankLinks.userId, userId)).orderBy(desc(schema.bankLinks.createdAt));

export function requirePlaid() {
  if (!plaidEnabled()) throw new ApiError(404, 'Bank linking is not available.', 'PLAID_DISABLED');
}
