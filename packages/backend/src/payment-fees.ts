import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { DEFAULT_PROVIDER_FEES, providerFeeFor, PROVIDER_FEE_LABEL, type FeeMethod, type ProviderFees } from '@3jn/shared/payment-fees';

/** Provider fee rates, stored in settings under "payment_fees" and set by staff in Platform settings. */
let cache: { at: number; value: ProviderFees } | null = null;

export async function providerFees(): Promise<ProviderFees> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'payment_fees'));
  const saved = (row?.value as Partial<ProviderFees> | undefined) ?? {};
  const value = {
    card: { ...DEFAULT_PROVIDER_FEES.card, ...saved.card },
    bitripay: { ...DEFAULT_PROVIDER_FEES.bitripay, ...saved.bitripay },
    koda: { ...DEFAULT_PROVIDER_FEES.koda, ...saved.koda },
  };
  cache = { at: Date.now(), value };
  return value;
}

export async function setProviderFees(next: ProviderFees, by: string) {
  await getDb()
    .insert(schema.settings)
    .values({ key: 'payment_fees', value: next, updatedBy: by })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedBy: by, updatedAt: new Date() } });
  cache = null;
}

/** The provider fee line to add to a checkout (none for simulated payments). */
export async function providerFeeLine(method: FeeMethod | 'simulated', base: number) {
  if (method === 'simulated') return { amount: 0, name: '' };
  const amount = providerFeeFor(base, (await providerFees())[method]);
  return { amount, name: PROVIDER_FEE_LABEL[method] };
}
