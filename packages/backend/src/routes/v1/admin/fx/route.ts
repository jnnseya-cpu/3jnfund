import { z } from 'zod';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { getRates, refreshRates, saveRates } from '@3jn/backend/fx';
import { isCurrency } from '@3jn/shared/currency';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN');
  return json(await getRates());
});

/** Fetch fresh rates from the configured source now. */
export const POST = route(async () => {
  const admin = await requireRole('ADMIN');
  const saved = await refreshRates();
  if (!saved) throw new ApiError(502, 'Could not fetch exchange rates from the configured source. Existing rates were kept.', 'FX_UNAVAILABLE');
  await audit({ actorId: admin.id, action: 'fx.refreshed', entityType: 'fx', entityId: 'rates', details: { saved } });
  return json(await getRates());
});

const body = z.object({
  rates: z.record(z.string(), z.coerce.number().positive().finite()).refine((r) => Object.keys(r).length > 0 && Object.keys(r).every(isCurrency), 'Use supported currency codes, e.g. {"KES": 129.5}.'),
});

/** Set rates by hand (units per 1 USD), e.g. when no automatic source is reachable. */
export const PUT = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const { rates } = await readJson(req, body);
  const saved = await saveRates(rates, `manual:${admin.id}`);
  await audit({ actorId: admin.id, action: 'fx.set', entityType: 'fx', entityId: 'rates', details: { rates } });
  return json({ saved, ...(await getRates()) });
});
