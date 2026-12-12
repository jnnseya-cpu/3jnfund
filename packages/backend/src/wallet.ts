import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { getDb, schema, type Database } from './db';
import { ApiError } from './http';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export const WELCOME_BONUS_ACU = Number(process.env.WELCOME_BONUS_ACU ?? 100);

/**
 * Credits (positive) or debits (negative) a user's AI credit balance and records
 * a ledger entry, atomically. Debits use paid credits after promo credits run out.
 */
export async function adjustAcu(
  opts: {
    userId: string;
    amount: number;
    type: 'WELCOME_BONUS' | 'PROMO_GRANT' | 'PAYMENT_CREDIT' | 'ADMIN_CREDIT' | 'AI_DEBIT' | 'REVERSAL';
    note?: string;
    reference?: string;
    createdBy?: string | null;
  },
  tx?: Tx
) {
  const run = async (t: Tx) => {
    const amount = Math.trunc(opts.amount);
    if (amount === 0) throw new ApiError(400, 'Amount must not be zero.');
    // Lock the user row for the duration of the transaction.
    const [u] = await t
      .select({ paid: schema.users.acuPaidBalance, promo: schema.users.acuPromoBalance })
      .from(schema.users)
      .where(eq(schema.users.id, opts.userId))
      .for('update');
    if (!u) throw new ApiError(404, 'User not found.');

    let paid = u.paid;
    let promo = u.promo;
    let fromPromo = 0;
    if (amount > 0) {
      if (opts.type === 'WELCOME_BONUS' || opts.type === 'PROMO_GRANT') promo += amount;
      else paid += amount;
    } else {
      const debit = -amount;
      if (paid + promo < debit) {
        throw new ApiError(402, 'Not enough AI credits. Please top up your wallet.', 'INSUFFICIENT_CREDITS');
      }
      fromPromo = Math.min(promo, debit);
      promo -= fromPromo;
      paid -= debit - fromPromo;
    }

    await t
      .update(schema.users)
      .set({ acuPaidBalance: paid, acuPromoBalance: promo, updatedAt: sql`now()` })
      .where(eq(schema.users.id, opts.userId));
    const [entry] = await t
      .insert(schema.walletLedger)
      .values({
        userId: opts.userId,
        type: opts.type,
        acuAmount: amount,
        balanceAfter: paid + promo,
        note: opts.note ?? null,
        reference: opts.reference ?? null,
        createdBy: opts.createdBy ?? null,
      })
      .returning();
    // fromPromo: how much of a debit came out of promotional credits (so a refund can put it back where it was).
    return { ...entry, fromPromo };
  };
  return tx ? run(tx) : getDb().transaction(run);
}
