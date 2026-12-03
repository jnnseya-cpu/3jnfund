'use client';

import { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type RaiseLike = { id: string; title: string; status: string; investorCount?: number; raisedAmount?: number; outcome?: string | null };

/** A funded raise cannot be deleted: investors hold agreements with the founder. */
export const canDeleteRaise = (r: RaiseLike) => r.status !== 'FUNDED' && r.outcome !== 'SUCCESS';

/**
 * The founder's "Delete" button for one raise, with a confirmation window. Without investor money the raise is
 * removed for good; once investors have paid, it is withdrawn and every investor is refunded. The server applies the
 * same rules and refuses a funded raise.
 */
export function DeleteRaiseButton({ r, onRemoved, className }: { r: RaiseLike; onRemoved: () => void; className?: string }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const hasInvestors = (r.investorCount ?? 0) > 0 || (r.raisedAmount ?? 0) > 0;
  const label = r.status === 'DRAFT' ? t('Delete draft') : t('Delete raise');

  useEffect(() => {
    if (!asking || busy) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAsking(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asking, busy]);

  if (!canDeleteRaise(r)) return null;

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ result: 'deleted' | 'withdrawn' }>(`/projects/${r.id}`, { method: 'DELETE' });
      if (res.result === 'withdrawn') {
        setDone(t('Raise withdrawn. Investors are being refunded and have been told by email.'));
        setTimeout(() => {
          setAsking(false);
          onRemoved();
        }, 2500);
      } else {
        setAsking(false);
        onRemoved();
      }
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Please try again.'));
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border border-[#ff8a8a]/50 px-4 text-sm font-semibold text-[#ff8a8a] hover:bg-[#ff8a8a]/10', className)}
      >
        <Trash2 size={14} /> {label}
      </button>
      {asking && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={() => !busy && setAsking(false)}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#ff8a8a]/40 bg-[#0f1526] p-6 text-left text-sm text-white shadow-2xl"
          >
            {done ? (
              <p role="status" className="font-semibold text-[#5ee6a0]">{done}</p>
            ) : (
              <>
                <p className="text-base font-bold">{hasInvestors ? t('Withdraw and delete “{title}”?', { title: r.title }) : t('Delete “{title}”?', { title: r.title })}</p>
                <p className="text-white/70">
                  {hasInvestors
                    ? t('Investors have already paid. The raise closes now, leaves the site and your dashboard, and every investor gets their investment and the 2% fee back. Records are kept for investors and the accounts. This cannot be undone.')
                    : t('The raise and everything in it are deleted for good. This cannot be undone.')}
                </p>
                {error && <p role="alert" className="text-[#ff8a8a]">{error}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={remove} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#c0392b] px-4 text-sm font-semibold text-white disabled:opacity-50">
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} {hasInvestors ? t('Withdraw and refund investors') : t('Delete for good')}
                  </button>
                  <button type="button" autoFocus onClick={() => { setAsking(false); setError(null); }} disabled={busy} className="inline-flex h-10 items-center rounded-full border border-white/20 px-4 text-sm font-semibold text-white hover:bg-white/10">
                    {t('Cancel')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
