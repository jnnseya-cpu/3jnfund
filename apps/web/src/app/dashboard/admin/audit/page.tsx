'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Log = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  actor: { id: string; name: string | null; email: string | null; role: string | null } | null;
  timestamp: string;
};

const time = (iso: string, locale: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const label = (action: string) => action.replace(/[._]/g, ' ');
const SENSITIVE = /(fail|reject|suspend|refund|revok|dispute|override|delete|grant|manual)/i;

/** Record of important actions: who did what, to which record, and when. */
export default function AuditLogsPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ logs: Log[] }>('/admin/audit/logs')
      .then((r) => setLogs(r.logs ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the audit log.'));
  }, []);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!logs || !term) return logs ?? [];
    return logs.filter((l) => [l.action, l.entityType, l.entityId, l.actor?.name, l.actor?.email, l.ip].some((v) => v?.toLowerCase().includes(term)));
  }, [logs, q]);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow"><ShieldCheck size={13} /> {t('Audit log')}</p>
        <h1 className="font-display mt-2 text-4xl">{t('Who did what, and when.')}</h1>
        <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('The latest 500 important actions: sign-ins, verification and listing decisions, payments, refunds, credit grants and settings changes.')}</p>
      </header>

      <label className="relative block max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--lux-muted))]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search action, person, email, record or IP')} className="field w-full !pl-9" aria-label={t('Search the audit log')} />
      </label>

      {error ? (
        <p className="panel p-6 text-[#ff8a8a]">{t(error)}</p>
      ) : !logs ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : shown.length === 0 ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">{logs.length ? t('Nothing matches your search.') : t('No actions recorded yet.')}</p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="stack-sm w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
              <tr><th className="px-4 py-3">{t('When')}</th><th className="px-4 py-3">{t('Who')}</th><th className="px-4 py-3">{t('Action')}</th><th className="px-4 py-3">{t('Record')}</th></tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="cursor-pointer border-t hairline align-top hover:bg-white/[0.03]" onClick={() => setOpen(open === l.id ? null : l.id)}>
                  <td className="tnum whitespace-nowrap px-4 py-3 text-[hsl(var(--lux-muted))]" data-label={t('When')}>{time(l.timestamp, locale)}</td>
                  <td className="px-4 py-3" data-label={t('Who')}>
                    {l.actor ? (
                      <>
                        <span className="font-semibold">{l.actor.name ?? t('Unknown')}</span>
                        <span className="block text-xs text-[hsl(var(--lux-muted))]">{l.actor.email}{l.actor.role ? ` · ${l.actor.role.toLowerCase().replace(/_/g, ' ')}` : ''}</span>
                      </>
                    ) : (
                      <span className="text-[hsl(var(--lux-muted))]">{t('System or AI agent')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3" data-label={t('Action')}>
                    <span className={SENSITIVE.test(l.action) ? 'font-semibold text-[#f2b84b]' : 'font-semibold'}>{label(l.action)}</span>
                    {open === l.id && l.details && Object.keys(l.details).length > 0 && (
                      <pre className="mt-2 max-w-xl overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-xs text-[hsl(var(--lux-muted))]">{JSON.stringify(l.details, null, 2)}</pre>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[hsl(var(--lux-muted))]" data-label={t('Record')}>
                    {l.entityType}{l.entityId ? ` · ${l.entityId.slice(0, 12)}` : ''}{l.ip ? <span className="block text-xs">IP {l.ip}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
