import { handleMobileMoneyWebhook } from '@3jn/backend/mobile-money-webhook';

export const dynamic = 'force-dynamic';

/** BitriPay webhook (BitriPay-Signature). Register https://<site>/api/v1/payments/bitripay/webhook in BitriPay. */
export const POST = (req: Request) => handleMobileMoneyWebhook('bitripay', req);
