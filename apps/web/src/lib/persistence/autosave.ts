import { apiRequest } from '@/lib/api-client';

/**
 * Persists autosaved work to the server. Per-user drafts are stored at
 * /api/v1/drafts/<collection>/<docId> with a short version history; the
 * global billing settings are stored by admins at /api/v1/admin/settings/billing.
 */
export interface AutosaveContext {
  collection: string;
  docId: string;
  data: unknown;
  changeSummary?: string;
}

function endpoint(collection: string, docId: string) {
  if (collection === 'billing_settings') return { path: '/admin/settings/billing', admin: true };
  return { path: `/drafts/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`, admin: false };
}

export class PersistenceEngine {
  static async autosave(ctx: AutosaveContext) {
    const { path, admin } = endpoint(ctx.collection, ctx.docId);
    await apiRequest(path, {
      method: 'PUT',
      body: admin ? { data: ctx.data } : { data: ctx.data, summary: ctx.changeSummary },
    });
  }

  static async retrieve<T = unknown>(collection: string, docId: string): Promise<T | null> {
    const { path, admin } = endpoint(collection, docId);
    const res = await apiRequest<{ data?: T; value?: T }>(path);
    return ((admin ? res.value : res.data) ?? null) as T | null;
  }
}
