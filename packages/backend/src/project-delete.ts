import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { audit } from './audit';
import { refundInvestment } from './lifecycle';
import { emit, L } from './comms';

/** Investment states that mean money was taken, or may still arrive: such a raise is withdrawn, never erased. */
const MONEY = ['PAID', 'HELD', 'REFUNDED', 'PAYMENT_PENDING'] as const;

/**
 * A founder deletes their raise.
 * - No investor money involved (draft, in review, sent back, rejected, or live with no payments): deleted for good.
 * - Investors have paid: the raise is withdrawn. It closes, disappears from the site and the founder's dashboard,
 *   every investor is refunded (amount + 2% fee; the provider's own fee is not refundable), and the records are
 *   kept for investors and the accounts. Payments still in progress are refunded by the daily job if they complete.
 * - A raise that succeeded cannot be deleted: investors hold agreements with the founder.
 * An admin can do the same to any founder's raise (`byAdmin`); the founder is then told, with the admin's reason.
 */
export async function deleteProject(projectId: string, actorId: string, opts: { byAdmin?: boolean; reason?: string } = {}) {
  const db = getDb();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project || project.withdrawnAt) throw new ApiError(404, 'Project not found.', 'NOT_FOUND');
  const [payout] = await db.select({ id: schema.payouts.id }).from(schema.payouts).where(eq(schema.payouts.projectId, projectId)).limit(1);
  if (project.outcome === 'SUCCESS' || project.status === 'FUNDED' || payout) {
    throw new ApiError(
      409,
      opts.byAdmin
        ? 'This raise reached its goal and investors hold agreements with the founder, so it cannot be deleted. Settle it with the founder and the investors first.'
        : 'This raise reached its goal and investors now hold agreements with you, so it cannot be deleted. Contact support@3jncrowdfunding.com if something needs to change.',
      'FUNDED_CANNOT_DELETE',
    );
  }
  const byAdmin = Boolean(opts.byAdmin) && actorId !== project.ownerId;
  const reason = opts.reason?.trim().slice(0, 500) || '';

  const invs = await db.select().from(schema.investments).where(eq(schema.investments.projectId, projectId));
  const withMoney = invs.filter((i) => (MONEY as readonly string[]).includes(i.status));

  if (!withMoney.length) {
    await db.transaction(async (tx) => {
      // Only unpaid, abandoned checkouts can be left; they go with the raise.
      if (invs.length) await tx.delete(schema.investments).where(eq(schema.investments.projectId, projectId));
      await tx.delete(schema.projects).where(eq(schema.projects.id, projectId));
    });
    await audit({ actorId, action: 'project.deleted', entityType: 'project', entityId: projectId, details: { title: project.title, status: project.status, byAdmin, reason: reason || undefined } });
    if (byAdmin) await tellFounder(project.ownerId, project.title, false, reason);
    return { result: 'deleted' as const, refunded: 0, refundsPending: 0 };
  }

  const now = new Date();
  const [closed] = await db
    .update(schema.projects)
    .set({ status: 'CLOSED', outcome: 'FAILED', closedAt: project.closedAt ?? now, withdrawnAt: now, updatedAt: now })
    .where(and(eq(schema.projects.id, projectId), inArray(schema.projects.status, ['DRAFT', 'SUBMITTED', 'PENDING_REVIEW', 'LIVE', 'CLOSED', 'REJECTED', 'REVISION_REQUESTED'])))
    .returning();
  if (!closed) throw new ApiError(409, 'This raise just changed. Reload the page and try again.', 'CHANGED');

  let refunded = 0;
  let refundsPending = 0;
  for (const inv of withMoney.filter((i) => i.status === 'PAID')) {
    try {
      await refundInvestment(inv, project.title, 'withdrawn');
      refunded++;
    } catch (e) {
      // Retried by the daily job until it goes through.
      refundsPending++;
      await audit({ action: 'refund.failed', entityType: 'investment', entityId: inv.id, details: { error: e instanceof Error ? e.message : String(e) } });
    }
  }
  await audit({ actorId, action: 'project.withdrawn', entityType: 'project', entityId: projectId, details: { title: project.title, raised: project.raisedAmount, refunded, refundsPending, byAdmin, reason: reason || undefined } });
  if (byAdmin) await tellFounder(project.ownerId, project.title, true, reason);
  return { result: 'withdrawn' as const, refunded, refundsPending };
}

/** The founder hears from 3JN Fund when an admin removes their raise, with the reason if one was given. */
async function tellFounder(ownerId: string, title: string, refunded: boolean, reason: string) {
  const why = reason ? `\n\n${reason}` : '';
  const body = refunded
    ? L(
        `3JN Fund removed ${title} from the platform. Every investor who paid is being refunded in full.${why}\n\nQuestions? Write to support@3jncrowdfunding.com.`,
        `3JN Fund a retiré ${title} de la plateforme. Chaque investisseur ayant payé est intégralement remboursé.${why}\n\nDes questions ? Écrivez à support@3jncrowdfunding.com.`,
        { es: `3JN Fund retiró ${title} de la plataforma. A cada inversor que pagó se le reembolsa la totalidad.${why}\n\n¿Preguntas? Escriba a support@3jncrowdfunding.com.`, pt: `A 3JN Fund removeu ${title} da plataforma. Todos os investidores que pagaram estão a ser reembolsados na totalidade.${why}\n\nDúvidas? Escreva para support@3jncrowdfunding.com.`, sw: `3JN Fund imeondoa ${title} kwenye jukwaa. Kila mwekezaji aliyelipa anarejeshewa pesa zote.${why}\n\nMaswali? Andika kwa support@3jncrowdfunding.com.`, ar: `أزالت 3JN Fund ${title} من المنصة. تتم إعادة المبلغ كاملًا إلى كل مستثمر دفع.${why}\n\nلديك أسئلة؟ راسلنا على support@3jncrowdfunding.com.` },
      )
    : L(
        `3JN Fund removed ${title} from the platform.${why}\n\nQuestions? Write to support@3jncrowdfunding.com.`,
        `3JN Fund a retiré ${title} de la plateforme.${why}\n\nDes questions ? Écrivez à support@3jncrowdfunding.com.`,
        { es: `3JN Fund retiró ${title} de la plataforma.${why}\n\n¿Preguntas? Escriba a support@3jncrowdfunding.com.`, pt: `A 3JN Fund removeu ${title} da plataforma.${why}\n\nDúvidas? Escreva para support@3jncrowdfunding.com.`, sw: `3JN Fund imeondoa ${title} kwenye jukwaa.${why}\n\nMaswali? Andika kwa support@3jncrowdfunding.com.`, ar: `أزالت 3JN Fund ${title} من المنصة.${why}\n\nلديك أسئلة؟ راسلنا على support@3jncrowdfunding.com.` },
      );
  await emit('raise.removed', ownerId, L('Your raise was removed', 'Votre levée a été retirée', { es: 'Su ronda fue retirada', pt: 'A sua captação foi removida', sw: 'Uchangishaji wako umeondolewa', ar: 'تمت إزالة جولة التمويل الخاصة بك' }), body, '/dashboard');
}
