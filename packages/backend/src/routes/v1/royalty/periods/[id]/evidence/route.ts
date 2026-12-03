import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { periodView, submitEvidence } from '@3jn/backend/royalty';
import { onRoyaltyEvidence } from '@3jn/backend/agents/triggers';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  grossReceipts: z.coerce.number().min(0).max(1e12),
  deductions: z.coerce.number().min(0).max(1e12).default(0),
  evidenceFileIds: z.array(z.string().uuid()).max(20).default([]),
  note: z.string().max(5000).optional(),
});

/** The founder reports a period's figures with evidence. The AI auditor then reviews it. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  await rateLimit(`royalty-evidence:${owner.id}`, 30, 60 * 60_000);
  const { id } = await params;
  const input = await readJson(req, body);
  const period = await submitEvidence({ periodId: id, userId: owner.id, ...input });
  onRoyaltyEvidence(period.id);
  return json(periodView(period));
});
