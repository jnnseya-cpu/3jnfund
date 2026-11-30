import { z } from 'zod';
import { route, json, readJson } from '@/server/http';
import { requireRole } from '@/server/auth';
import { adjustAcu } from '@/server/wallet';
import { audit, notify } from '@/server/audit';

const body = z.object({
  userId: z.string().uuid(),
  amount_acu: z.coerce.number().int().min(1).max(1_000_000),
  reason: z.string().trim().min(3, 'Give a reason for the grant.').max(500),
});

export const POST = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const input = await readJson(req, body);
  const entry = await adjustAcu({ userId: input.userId, amount: input.amount_acu, type: 'ADMIN_CREDIT', note: input.reason, createdBy: admin.id });
  await notify(input.userId, 'AI credits added', `${input.amount_acu.toLocaleString()} credits were added to your wallet.`, '/dashboard/wallet');
  await audit({ actorId: admin.id, action: 'acu.granted', entityType: 'user', entityId: input.userId, details: input });
  return json({ ok: true, balanceAfter: entry.balanceAfter });
});
