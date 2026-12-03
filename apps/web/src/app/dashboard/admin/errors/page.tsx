'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bug, ExternalLink, Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type ErrorRow = {
  id: string;
  source: 'server' | 'client';
  route: string;
  method: string | null;
  name: string | null;
  message: string;
  stack: string | null;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
  status: 'open' | 'reported' | 'resolved' | 'ignored';
  issueUrl: string | null;
  triage: { title?: string; severity?: string; likelyCause?: string; whereToLook?: string[]; userImpact?: string } | null;
};
type Setup = { recording: boolean; issues: boolean; repo: string | null; autofix: boolean };

const FILTERS = [
  ['', 'Needs attention'],
  ['resolved', 'Resolved'],
  ['ignored', 'Ignored'],
] as const;

const SEVERITY: Record<string, string> = { critical: 'text-[#ff8a8a]', high: 'text-[#f2b84b]', medium: 'text-[#9cc3ff]', low: 'text-[hsl(var(--lux-muted))]' };

/** Errors seen on the live site, grouped by problem, with the AI triage and the GitHub issue filed for each. */
export default function ErrorsPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const [filter, setFilter] = useState('');
  const [rows, setRows] = useState<ErrorRow[] | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null);
    apiRequest<{ errors: ErrorRow[]; setup: Setup }>(`/admin/errors${filter ? `?status=${filter}` : ''}`)
      .then((r) => {
        setRows(r.errors);
        setSetup(r.setup);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'));
  }, [filter]);
  useEffect(load, [load]);

  const mark = async (id: string, status: 'open' | 'resolved' | 'ignored') => {
    setBusy(id);
    try {
      await apiRequest(`/admin/errors/${id}`, { method: 'PATCH', body: { status } });
      setRows((rs) => rs?.filter((r) => r.id !== id) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const when = (iso: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow"><Bug size={13} /> {t('Errors')}</p>
        <h1 className="font-display mt-2 text-4xl">{t('What broke on the live site.')}</h1>
        <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('Every unexpected error on the server or in a visitor’s browser, grouped by problem, with personal data removed. Once a day the AI explains new problems and files them on GitHub; server errors also get a proposed fix as a pull request for you to review.')}</p>
        {setup && !setup.issues && (
          <p className="mt-3 max-w-2xl rounded-xl border border-[#d28e05]/40 bg-[#d28e05]/[0.08] p-3 text-sm">{t('GitHub is not connected, so problems are only listed here. Add GITHUB_ISSUES_TOKEN in the hosting settings to file them as issues automatically.')}</p>
        )}
      </header>

      <div className="flex flex-wrap gap-2" role="tablist">
        {FILTERS.map(([v, l]) => (
          <button key={v} type="button" role="tab" aria-selected={filter === v} onClick={() => setFilter(v)} className={`rounded-full border px-4 py-1.5 text-sm ${filter === v ? 'border-[hsl(var(--lux-gold))] text-white' : 'border-white/15 text-[hsl(var(--lux-muted))]'}`}>
            {t(l)}
          </button>
        ))}
      </div>

      {error ? (
        <p className="panel p-6 text-[#ff8a8a]">{t(error)}</p>
      ) : !rows ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : rows.length === 0 ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">{filter ? t('Nothing here.') : t('No errors need attention.')}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="panel p-5">
              <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="w-full text-left">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{r.triage?.title ?? `${r.name ?? 'Error'}: ${r.message}`}</p>
                  <span className="tnum text-xs text-[hsl(var(--lux-muted))]">{t('{n} times', { n: r.count })} · {t('last {when}', { when: when(r.lastSeenAt) })}</span>
                </div>
                <p className="mt-1 text-xs text-[hsl(var(--lux-muted))]">
                  {r.source === 'server' ? t('Server') : t('Browser')} · <code>{r.method ? `${r.method} ` : ''}{r.route}</code>
                  {r.triage?.severity && <> · <span className={`font-semibold ${SEVERITY[r.triage.severity] ?? ''}`}>{t(r.triage.severity)}</span></>}
                </p>
              </button>
              {open === r.id && (
                <div className="mt-4 space-y-3 text-sm">
                  {r.triage?.userImpact && <p><strong>{t('What people see:')}</strong> {r.triage.userImpact}</p>}
                  {r.triage?.likelyCause && <p><strong>{t('Likely cause:')}</strong> {r.triage.likelyCause}</p>}
                  {!!r.triage?.whereToLook?.length && <p><strong>{t('Look first at:')}</strong> {r.triage.whereToLook.join(', ')}</p>}
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-xs text-[hsl(var(--lux-muted))]">{`${r.name ?? 'Error'}: ${r.message}\n\n${r.stack ?? ''}`}</pre>
                  <p className="text-xs text-[hsl(var(--lux-muted))]">{t('First seen {when}', { when: when(r.firstSeenAt) })}</p>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {r.issueUrl && (
                  <a href={r.issueUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost !h-9 !text-sm">{t('GitHub issue')} <ExternalLink size={13} /></a>
                )}
                {r.status === 'resolved' || r.status === 'ignored' ? (
                  <button type="button" disabled={busy === r.id} onClick={() => mark(r.id, 'open')} className="btn-ghost !h-9 !text-sm">{t('Reopen')}</button>
                ) : (
                  <>
                    <button type="button" disabled={busy === r.id} onClick={() => mark(r.id, 'resolved')} className="btn-gold !h-9 !text-sm">{t('Mark fixed')}</button>
                    <button type="button" disabled={busy === r.id} onClick={() => mark(r.id, 'ignored')} className="btn-ghost !h-9 !text-sm">{t('Ignore')}</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
