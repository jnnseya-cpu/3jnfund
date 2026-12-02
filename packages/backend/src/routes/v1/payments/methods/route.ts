import { route, json } from '@3jn/backend/http';
import { availableMethods } from '@3jn/backend/payments';
import { providerFees } from '@3jn/backend/payment-fees';

export const dynamic = 'force-dynamic';

const LABELS = {
  card: { label: 'Card', description: 'Visa, Mastercard and more, through Stripe.' },
  bitripay: { label: 'Mobile money (BitriPay)', description: 'Orange Money, M-Pesa, Airtel Money, Africell and more.' },
  koda: { label: 'Mobile money (KODA)', description: 'Pay by mobile money, then confirm with the code from your SMS.' },
} as const;

/** Payment methods this site offers right now. Empty when payments are simulated. */
export const GET = route(async () => {
  const fees = await providerFees();
  // fee: the provider's rate, added on top of every payment made this way.
  const methods = availableMethods().map((id) => ({ id, ...LABELS[id], fee: fees[id] }));
  return json({ methods, simulated: !methods.length && process.env.PAYMENTS_SIMULATE === 'true' });
});
