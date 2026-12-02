import { route, json } from '@3jn/backend/http';
import { availableMethods } from '@3jn/backend/payments';

export const dynamic = 'force-dynamic';

const LABELS = {
  card: { label: 'Card', description: 'Visa, Mastercard and more, through Stripe.' },
  bitripay: { label: 'Mobile money (BitriPay)', description: 'Orange Money, M-Pesa, Airtel Money, Africell and more.' },
  koda: { label: 'Mobile money (KODA)', description: 'Pay by mobile money, then confirm with the code from your SMS.' },
} as const;

/** Payment methods this site offers right now. Empty when payments are simulated. */
export const GET = route(async () => {
  const methods = availableMethods().map((id) => ({ id, ...LABELS[id] }));
  return json({ methods, simulated: !methods.length && process.env.PAYMENTS_SIMULATE === 'true' });
});
