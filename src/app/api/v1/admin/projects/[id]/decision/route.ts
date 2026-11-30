import { z } from 'zod';
import { route, json, readJson } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicProject } from '@/server/projects';
import { decideProject } from '@/server/decisions';
import { onProjectLive } from '@/server/agents/triggers';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  decision: z.enum(['LIVE', 'REJECTED', 'REVISION_REQUESTED']),
  notes: z.string().max(5000).optional(),
});

export const POST = route<Ctx>(async (req, { params }) => {
  const reviewer = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const { decision, notes } = await readJson(req, body);
  const updated = await decideProject({ projectId: id, decision, notes, reviewerId: reviewer.id });
  if (decision === 'LIVE') onProjectLive(updated.id);
  return json(toPublicProject(updated));
});
