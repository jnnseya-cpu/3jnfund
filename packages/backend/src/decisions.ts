import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { audit } from './audit';
import { emit, L } from './comms';
import { clampCampaignDays } from '@3jn/shared/deal-terms';

/**
 * Decisions shared by staff endpoints and AI agents, so both follow exactly
 * the same rules. `reviewerId` is null when an agent acts on its own.
 */

export async function reviewKyc(opts: { applicationId: string; status: 'APPROVED' | 'REJECTED'; notes?: string | null; reviewerId: string | null; agentRunId?: string }) {
  const { applicationId, status, notes, reviewerId } = opts;
  if (status === 'REJECTED' && !notes?.trim()) throw new ApiError(400, 'Please give a reason so the person can fix it.');
  const db = getDb();
  const updated = await db.transaction(async (tx) => {
    const [k] = await tx.select().from(schema.kycApplications).where(eq(schema.kycApplications.id, applicationId)).for('update');
    if (!k) throw new ApiError(404, 'Application not found.');
    if (k.status !== 'SUBMITTED') throw new ApiError(400, 'This application has already been reviewed.');
    if (reviewerId && k.userId === reviewerId) throw new ApiError(403, 'You cannot review your own application.', 'FORBIDDEN');
    const [u] = await tx
      .update(schema.kycApplications)
      .set({ status, adminNotes: notes ?? null, reviewedBy: reviewerId, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.kycApplications.id, applicationId))
      .returning();
    await tx.update(schema.users).set({ kycStatus: status, updatedAt: new Date() }).where(eq(schema.users.id, k.userId));
    return u;
  });
  await emit(
    status === 'APPROVED' ? 'kyc.approved' : 'kyc.rejected',
    updated.userId,
    status === 'APPROVED' ? L('Identity verified', 'Identité vérifiée', { es: 'Identidad verificada', pt: 'Identidade verificada', sw: 'Utambulisho umethibitishwa', ar: 'تم التحقق من الهوية' }) : L('Verification needs attention', 'Votre vérification demande une action', { es: 'Su verificación requiere atención', pt: 'A sua verificação requer atenção', sw: 'Uthibitishaji wako unahitaji hatua', ar: 'يتطلب التحقق من هويتك إجراءً منك' }),
    status === 'APPROVED' ? L('You can now invest and raise on 3JN Fund.', 'Vous pouvez maintenant investir et lever des fonds sur 3JN Fund.', { es: 'Ya puede invertir y recaudar fondos en 3JN Fund.', pt: 'Já pode investir e angariar fundos na 3JN Fund.', sw: 'Sasa unaweza kuwekeza na kuchangisha mtaji kwenye 3JN Fund.', ar: 'يمكنك الآن الاستثمار وجمع التمويل على 3JN Fund.' }) : notes ?? '',
    '/kyc'
  );
  await audit({
    actorId: reviewerId,
    action: `kyc.${status.toLowerCase()}`,
    entityType: 'kyc',
    entityId: applicationId,
    details: { adminNotes: notes, ...(opts.agentRunId ? { agentRunId: opts.agentRunId, by: 'ai-agent' } : {}) },
  });
  return updated;
}

export async function decideProject(opts: {
  projectId: string;
  decision: 'LIVE' | 'REJECTED' | 'REVISION_REQUESTED';
  notes?: string | null;
  reviewerId: string | null;
  agentRunId?: string;
}) {
  const { projectId, decision, notes, reviewerId } = opts;
  const db = getDb();
  const [row] = await db
    .select({ project: schema.projects, ownerKyc: schema.users.kycStatus })
    .from(schema.projects)
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(eq(schema.projects.id, projectId));
  if (!row) throw new ApiError(404, 'Project not found.');
  // Nobody reviews their own raise.
  if (reviewerId && reviewerId === row.project.ownerId) throw new ApiError(403, 'You cannot review your own raise. Another reviewer must decide it.', 'REVIEW_SEPARATION');
  // A raise waiting for review can be decided by anyone allowed; a person (never the AI) can also overrule an earlier
  // "changes requested" or "rejected" decision, for example one made by the AI reviewer.
  const waiting = ['PENDING_REVIEW', 'SUBMITTED'].includes(row.project.status);
  // A person may also send the founder an updated list of changes on a raise already sent back.
  const resend = row.project.status === 'REVISION_REQUESTED' && decision === 'REVISION_REQUESTED' && (notes ?? '').trim() !== (row.project.reviewNotes ?? '').trim();
  const overrule = !!reviewerId && ['REVISION_REQUESTED', 'REJECTED'].includes(row.project.status) && (row.project.status !== decision || resend) && !row.project.withdrawnAt;
  if (!waiting && !overrule) throw new ApiError(400, 'This project is not waiting for review.');
  if (decision !== 'LIVE' && !notes?.trim()) throw new ApiError(400, 'Please explain the decision so the founder knows what to change.');
  if (decision === 'LIVE' && row.ownerKyc !== 'APPROVED') {
    throw new ApiError(400, "The founder's identity must be verified before the project can go live.", 'OWNER_KYC_REQUIRED');
  }
  const now = new Date();
  const [updated] = await db
    .update(schema.projects)
    .set({
      status: decision,
      reviewNotes: notes ?? null,
      reviewedBy: reviewerId,
      updatedAt: now,
      ...(decision === 'LIVE' && { launchedAt: now, endDate: new Date(now.getTime() + clampCampaignDays(row.project.campaignDurationDays) * 86400_000), campaignDurationDays: clampCampaignDays(row.project.campaignDurationDays) }),
    })
    .where(eq(schema.projects.id, projectId))
    .returning();

  const msg = {
    LIVE: [L('Your project is live', 'Votre projet est en ligne', { es: 'Su proyecto está publicado', pt: 'O seu projeto está publicado', sw: 'Mradi wako sasa uko hewani', ar: 'مشروعك منشور الآن' }), L(`${updated.title} is now open to investors.`, `${updated.title} est maintenant ouvert aux investisseurs.`, { es: `${updated.title} ya está abierto a los inversores.`, pt: `${updated.title} já está aberto aos investidores.`, sw: `${updated.title} sasa iko wazi kwa wawekezaji.`, ar: `أصبح ${updated.title} مفتوحًا الآن للمستثمرين.` })],
    REJECTED: [L('Your project was not approved', "Votre projet n'a pas été approuvé", { es: 'Su proyecto no fue aprobado', pt: 'O seu projeto não foi aprovado', sw: 'Mradi wako haukuidhinishwa', ar: 'لم تتم الموافقة على مشروعك' }), notes ?? ''],
    REVISION_REQUESTED: [L('Changes requested on your project', 'Modifications demandées sur votre projet', { es: 'Se solicitan cambios en su proyecto', pt: 'Foram pedidas alterações ao seu projeto', sw: 'Mabadiliko yameombwa kwenye mradi wako', ar: 'طُلبت تعديلات على مشروعك' }), notes ?? ''],
  }[decision];
  const event = { LIVE: 'raise.live', REJECTED: 'raise.rejected', REVISION_REQUESTED: 'raise.changes_requested' }[decision];
  await emit(event, updated.ownerId, msg[0], msg[1], `/projects/${updated.slug}`);
  await audit({
    actorId: reviewerId,
    action: `project.${decision.toLowerCase()}`,
    entityType: 'project',
    entityId: projectId,
    details: { notes, ...(opts.agentRunId ? { agentRunId: opts.agentRunId, by: 'ai-agent' } : {}) },
  });
  return updated;
}
