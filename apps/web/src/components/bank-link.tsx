'use client';

import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Landmark, Loader2, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import type { BankLink } from '@3jn/shared/types';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';

type Status = { enabled: boolean; available: boolean; links: BankLink[] };
type PlaidHandler = { open: () => void; destroy: () => void };
type PlaidMeta = { accounts: { id: string }[]; institution: { institution_id?: string; name?: string } | null };
declare global {
  interface Window {
    Plaid?: { create: (o: { token: string; onSuccess: (publicToken: string, meta: PlaidMeta) => void; onExit: (err: unknown) => void }) => PlaidHandler };
  }
}

const PLAID_SCRIPT = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';

function loadPlaid(): Promise<void> {
  if (window.Plaid) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PLAID_SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the bank connection window. Please try again.'));
    document.head.appendChild(s);
  });
}

const OWNERSHIP: Record<BankLink['ownership'], { text: string; cls: string }> = {
  VERIFIED: { text: 'Account holder confirmed', cls: 'text-[#5ee6a0]' },
  MISMATCH: { text: 'Account holder name differs from yours; our compliance team may ask about it', cls: 'text-[#f2b84b]' },
  UNAVAILABLE: { text: 'Your bank did not share the account holder name', cls: 'text-[hsl(var(--lux-muted))]' },
};

/**
 * Link a bank account with Plaid. Renders nothing unless Plaid is switched on
 * for the site and works in the user's country.
 */
export function BankLinkCard({ className = '' }: { className?: string }) {
  const t = useT();
  const [status, setStatus] = useState<Status | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => apiRequest<Status>('/bank').then(setStatus).catch(() => setStatus(null)), []);
  useEffect(() => void refresh(), [refresh]);

  const open = useCallback(
    async (reconnectId?: string) => {
      setBusy(reconnectId ?? 'new');
      setError(null);
      try {
        const [{ linkToken }] = await Promise.all([apiRequest<{ linkToken: string }>('/bank/link-token', { method: 'POST', body: { reconnectId } }), loadPlaid()]);
        const handler = window.Plaid!.create({
          token: linkToken,
          onSuccess: async (publicToken, meta) => {
            try {
              if (!reconnectId) {
                await apiRequest('/bank/exchange', {
                  method: 'POST',
                  body: { publicToken, accountId: meta.accounts[0]?.id, institution: { id: meta.institution?.institution_id, name: meta.institution?.name }, consent: true },
                });
              }
              await refresh();
            } catch (e) {
              setError(e instanceof Error ? t(e.message) : t('Linking failed. Please try again.'));
            } finally {
              setBusy(null);
              handler.destroy();
            }
          },
          onExit: () => {
            setBusy(null);
            handler.destroy();
            void refresh();
          },
        });
        handler.open();
      } catch (e) {
        setError(e instanceof Error ? t(e.message) : t('Linking failed. Please try again.'));
        setBusy(null);
      }
    },
    [refresh, t]
  );

  async function remove(id: string) {
    if (!window.confirm(t('Remove this bank? 3JN Fund will no longer have access to it.'))) return;
    setBusy(id);
    try {
      await apiRequest(`/bank/${id}`, { method: 'DELETE' });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not remove it. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  if (!status?.enabled || !status.available) return null;

  return (
    <section className={`panel p-6 ${className}`} aria-labelledby="bank-link-title">
      <h2 id="bank-link-title" className="flex items-center gap-2 text-lg font-bold"><Landmark size={18} className="text-[#d9c99f]" /> {t('Link your bank')} <span className="text-sm font-normal text-[hsl(var(--lux-muted))]">({t('optional')})</span></h2>
      <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
        {t('Confirms that you own the bank account, which helps your verification. Connected securely through Plaid: we never see your bank login, and linking moves no money.')}
      </p>

      {status.links.length > 0 && (
        <ul className="mt-4 space-y-3">
          {status.links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border hairline p-3">
              <div className="min-w-0">
                <p className="font-semibold">{l.institutionName ?? t('Bank')} ···{l.accountMask ?? '----'} <span className="text-sm font-normal text-[hsl(var(--lux-muted))]">{l.accountName}</span></p>
                {l.status === 'LOGIN_REQUIRED' ? (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#f2b84b]"><TriangleAlert size={13} /> {t('Your bank needs you to sign in again')}</p>
                ) : (
                  <p className={`mt-0.5 flex items-center gap-1 text-xs ${OWNERSHIP[l.ownership].cls}`}>{l.ownership === 'VERIFIED' && <BadgeCheck size={13} />}{t(OWNERSHIP[l.ownership].text)}</p>
                )}
              </div>
              <div className="flex gap-2">
                {l.status === 'LOGIN_REQUIRED' && (
                  <button type="button" onClick={() => open(l.id)} disabled={!!busy} className="btn-gold !h-9 !px-4 !text-sm">
                    {busy === l.id ? <Loader2 size={14} className="animate-spin" /> : <><RefreshCw size={14} /> {t('Reconnect')}</>}
                  </button>
                )}
                <button type="button" onClick={() => remove(l.id)} disabled={!!busy} className="btn-ghost !h-9 !px-3" aria-label={t('Remove {bank}', { bank: l.institutionName ?? t('bank') })}>
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
        <span>{t('I agree to share my bank account details and account holder name with 3JN Fund through Plaid, to confirm I own the account. I can remove the link at any time.')}</span>
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
      <button type="button" onClick={() => open()} disabled={!consent || !!busy} className="btn-ghost mt-4 disabled:opacity-40">
        {busy === 'new' ? <Loader2 size={16} className="animate-spin" /> : <><Landmark size={16} /> {status.links.length ? t('Link another bank') : t('Link a bank account')}</>}
      </button>
    </section>
  );
}
