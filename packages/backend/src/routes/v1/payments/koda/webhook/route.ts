import { handleMobileMoneyWebhook } from '@3jn/backend/mobile-money-webhook';

export const dynamic = 'force-dynamic';

/** KODA webhook (x-koda-signature). Register https://<site>/api/v1/payments/koda/webhook in KODA. */
export const POST = (req: Request) => handleMobileMoneyWebhook('koda', req);
