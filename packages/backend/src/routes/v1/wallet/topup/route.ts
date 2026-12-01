import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { paymentMode, createCheckout, confirmTopup } from '@3jn/backend/payments';

/** Price (GBP) -> AI credits. Larger packages include bonus credits. Shown on the wallet page. */
const PACKAGES: Record<number, number> = { 10: 1000, 20: 2200, 30: 3520 };

const body = z.object({
  package_gbp: z.coerce.number().refine((v) => v in PACKAGES, 'Choose one of the available packages.'),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`topup:${user.id}`, 10, 60 * 60_000);
  const { package_gbp } = await readJson(req, body);
  const acu = PACKAGES[package_gbp];
  const mode = paymentMode();

  if (mode === 'simulated') {
    await confirmTopup(user.id, acu, `SIMULATED-TOPUP-${user.id}-${Date.now()}`);
    return json({ simulated: true, credited: acu });
  }

  const session = await createCheckout({
    req,
    kind: 'topup',
    refId: `${user.id}:${acu}`,
    userEmail: user.email,
    currency: 'GBP',
    lines: [{ name: `${acu.toLocaleString()} AI credits`, amount: package_gbp }],
    successPath: '/dashboard/wallet?topup=success',
    cancelPath: '/dashboard/wallet?topup=cancelled',
  });
  return json({ checkoutUrl: session.url });
});
