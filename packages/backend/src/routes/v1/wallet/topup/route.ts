import { BASE_CURRENCY } from '@3jn/shared/currency';
import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { resolveMethod, createCheckout, confirmTopup } from '@3jn/backend/payments';
import { providerFeeLine } from '@3jn/backend/payment-fees';

/** Price (USD) -> AI credits. Larger packages include bonus credits. Shown on the wallet page. */
const PACKAGES: Record<number, number> = { 10: 1000, 20: 2200, 30: 3520 };

const body = z.object({
  package_usd: z.coerce.number().refine((v) => v in PACKAGES, 'Choose one of the available packages.'),
  method: z.enum(['card', 'bitripay', 'koda']).optional(),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`topup:${user.id}`, 10, 60 * 60_000);
  const { package_usd, method } = await readJson(req, body);
  const acu = PACKAGES[package_usd];
  const mode = resolveMethod(method);

  if (mode === 'simulated') {
    await confirmTopup(user.id, acu, `SIMULATED-TOPUP-${user.id}-${Date.now()}`);
    return json({ simulated: true, credited: acu });
  }

  const provider = await providerFeeLine(mode, package_usd);
  const session = await createCheckout({
    req,
    kind: 'topup',
    refId: `${user.id}:${acu}`,
    userEmail: user.email,
    currency: BASE_CURRENCY,
    lines: [{ name: `${acu.toLocaleString()} AI credits`, amount: package_usd }, { name: provider.name, amount: provider.amount }],
    successPath: '/dashboard/wallet?topup=success',
    cancelPath: '/dashboard/wallet?topup=cancelled',
    method: mode,
    userId: user.id,
  });
  return json({ checkoutUrl: session.url });
});
