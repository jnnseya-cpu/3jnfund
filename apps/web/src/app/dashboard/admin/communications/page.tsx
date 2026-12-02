'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, Send } from 'lucide-react';
import { CATEGORIES, CHANNEL_LABELS, type Channel, type CommsEvent } from '@3jn/shared/comms';
import { apiRequest } from '@/lib/api-client';
import { StatTile } from '@/components/charts';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Overview = {
  totals: { events: number; categories: number; mandatory: number; delivered: number; attempted: number; channelsWired: Channel[] };
  channels: { channel: Channel; wired: boolean; provider: string; events: number; sent: number; sandbox: number; failed: number }[];
  catalogue: CommsEvent[];
  recent: { id: string; eventKey: string; channel: Channel; status: string; provider: string | null; recipient: string | null; subject: string | null; error: string | null; isTest: boolean; createdAt: string; userName: string | null }[];
};
type TestResult = { channel: Channel; status: string; provider: string | null; recipient: string | null; error: string | null }[];

const STATUS_CLS: Record<string, string> = {
  sent: 'bg-[#0aac23]/15 text-[#5ee6a0]',
  delivered: 'bg-[#0aac23]/15 text-[#5ee6a0]',
  sandbox: 'bg-[#d9c99f]/15 text-[#d9c99f]',
  opted_out: 'bg-white/10 text-[hsl(var(--lux-muted))]',
  skipped: 'bg-white/10 text-[hsl(var(--lux-muted))]',
  failed: 'bg-[#eb6263]/15 text-[#ff8a8a]',
};
const SEVERITY_CLS: Record<string, string> = { info: 'text-[#d9c99f]', success: 'text-[#5ee6a0]', warning: 'text-[#f2b84b]', critical: 'text-[#ff8a8a]' };
const STATUS_LABEL: Record<string, string> = { sandbox: 'sandbox (not sent)', opted_out: 'opted out' };
const AUDIENCE_LABEL: Record<string, string> = { staff: 'to staff', user: 'to any user', investor: 'to investors', founder: 'to founders' };

const Chip = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-semibold', className ?? 'bg-white/[0.07] text-[hsl(var(--lux-text)/0.85)]')}>{children}</span>
);
const time = (iso: string, locale: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function CommunicationsPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [event, setEvent] = useState('account.welcome');
  const [preview, setPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);

  const load = useCallback(() => apiRequest<Overview>('/admin/comms').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load.')), []);
  useEffect(() => void load(), [load]);

  const byCategory = useMemo(() => CATEGORIES.map((c) => ({ c, events: data?.catalogue.filter((e) => e.category === c) ?? [] })), [data]);
  const selected = data?.catalogue.find((e) => e.key === event);

  const [smtp, setSmtp] = useState<{ ok: boolean; error?: string; host?: string; port?: number; user?: string } | null>(null);
  const [checking, setChecking] = useState(false);
  async function verifyEmail() {
    setChecking(true);
    setSmtp(null);
    try {
      setSmtp(await apiRequest('/admin/comms/verify-email', { method: 'POST', body: {} }));
    } catch (e) {
      setSmtp({ ok: false, error: e instanceof Error ? e.message : 'Check failed.' });
    } finally {
      setChecking(false);
    }
  }

  async function sendTest() {
    setSending(true);
    setTest(null);
    try {
      setTest((await apiRequest<{ deliveries: TestResult }>('/admin/comms/test', { method: 'POST', body: { event } })).deliveries);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Test failed.');
    } finally {
      setSending(false);
    }
  }

  if (error && !data) return <p className="panel p-6 text-[#ff8a8a]">{t(error)}</p>;
  if (!data) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const totals = data.totals;
  const maxEvents = Math.max(...data.channels.map((c) => c.events), 1);

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow">{t('Communications')}</p>
        <h1 className="font-display mt-2 text-4xl">{t('One event engine, every channel.')}</h1>
        <p className="mt-2 max-w-3xl text-[hsl(var(--lux-muted))]">{t("Every message the platform sends is an event below, fanned out to in-app, email, SMS, WhatsApp and push. Mandatory notices (security, money, compliance) ignore users' opt-outs. Channels without a provider record attempts as sandbox, so every flow stays testable.")}</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t('Catalogue events')} value={totals.events} note={t('{n} categories', { n: totals.categories })} accent="var(--viz-1)" />
        <StatTile label={t('Mandatory notices')} value={totals.mandatory} note={t('bypass user opt-outs')} accent="var(--viz-5)" />
        <StatTile label={t('Messages delivered')} value={totals.delivered} note={t('of {n} attempted · 30 days', { n: totals.attempted })} accent="var(--viz-3)" />
        <StatTile label={t('Channels live')} value={totals.channelsWired.length} note={totals.channelsWired.map((c) => t(CHANNEL_LABELS[c]).toLowerCase()).join(' · ')} accent="var(--viz-2)" />
      </div>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">{t('Channel coverage')}</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">{t('How many events use each channel, and what happened in the last 30 days.')}</p>
        <div className="mt-5 space-y-4">
          {data.channels.map((c) => (
            <div key={c.channel}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">{t(CHANNEL_LABELS[c.channel])} <span className={cn('ml-1 text-xs font-normal', c.wired ? 'text-[#5ee6a0]' : 'text-[hsl(var(--lux-muted))]')}>{c.wired ? t('live · {provider}', { provider: c.provider }) : t('not set up: sandbox only')}</span></span>
                <span className="tnum text-[hsl(var(--lux-muted))]">{t('{events} events · {sent} sent', { events: c.events, sent: c.sent })}{c.sandbox ? ` · ${t('{n} sandbox', { n: c.sandbox })}` : ''}{c.failed ? ` · ${t('{n} failed', { n: c.failed })}` : ''}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/[0.06]"><div className="h-2 rounded-full" style={{ width: `${(c.events / maxEvents) * 100}%`, background: c.wired ? 'var(--viz-1)' : 'hsl(var(--lux-muted) / 0.5)' }} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">{t('Template check')}</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Preview the branded email exactly as recipients get it, or fire any event to yourself on all its channels.')}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={event} onChange={(e) => { setEvent(e.target.value); setTest(null); }} className="field min-w-[16rem] flex-1" aria-label={t('Event')}>
            {byCategory.map(({ c, events }) => (
              <optgroup key={c} label={t(c)}>
                {events.map((e) => <option key={e.key} value={e.key}>{t(e.name)} · {e.key}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" onClick={() => setPreview((v) => !v)} className="btn-ghost !h-11"><Eye size={16} /> {preview ? t('Hide email') : t('Preview email')}</button>
          <button type="button" onClick={verifyEmail} disabled={checking} className="btn-ghost !h-11">{checking ? <Loader2 size={16} className="animate-spin" /> : t('Test email connection')}</button>
          <button type="button" onClick={sendTest} disabled={sending} className="btn-gold !h-11">{sending ? <Loader2 size={16} className="animate-spin" /> : <><Send size={16} /> {t('Send test to me')}</>}</button>
        </div>
        {smtp && (
          <p className={cn('mt-3 text-sm', smtp.ok ? 'text-[#5ee6a0]' : 'text-[#ff8a8a]')}>
            {smtp.ok ? t('Mail server login works ({user} at {host}:{port}).', { user: smtp.user ?? '', host: smtp.host ?? '', port: smtp.port ?? '' }) : t('Mail server check failed: {error}', { error: smtp.error ? t(smtp.error) : '' })}
          </p>
        )}
        {selected && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className={SEVERITY_CLS[selected.severity]}>{t(selected.severity)}</span>
            {selected.mandatory && <Chip className="bg-[#eb6263]/15 text-[#ff8a8a]">{t('mandatory')}</Chip>}
            {selected.channels.map((c) => <Chip key={c}>{t(CHANNEL_LABELS[c])}</Chip>)}
            <span className="text-[hsl(var(--lux-muted))]">{AUDIENCE_LABEL[selected.audience] ? t(AUDIENCE_LABEL[selected.audience]) : `to ${selected.audience}s`}</span>
          </p>
        )}
        {test && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {test.map((d) => (
              <li key={d.channel} className="flex flex-wrap items-center gap-2">
                <span className="w-20 font-semibold">{t(CHANNEL_LABELS[d.channel])}</span>
                <Chip className={STATUS_CLS[d.status]}>{t(STATUS_LABEL[d.status] ?? d.status)}</Chip>
                <span className="text-[hsl(var(--lux-muted))]">{[d.provider, d.recipient].filter(Boolean).join(' · ')}{d.error ? ` · ${d.error}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {preview && <iframe title={t('Email preview')} src={`/api/v1/admin/comms/preview?event=${encodeURIComponent(event)}`} className="mt-5 h-[560px] w-full rounded-2xl border hairline bg-white" />}
      </section>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">{t('Recent deliveries')}</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Every event × channel × recipient, newest first.')}</p>
        {data.recent.length === 0 ? (
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">{t('Nothing sent yet.')}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="stack-sm w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
                <tr><th className="py-2 pr-3">{t('Channel')}</th><th className="py-2 pr-3">{t('Event')}</th><th className="py-2 pr-3">{t('To')}</th><th className="py-2 pr-3">{t('Status')}</th><th className="py-2">{t('When')}</th></tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id} className="border-t hairline">
                    <td className="py-2 pr-3 font-semibold" data-label={t('Channel')}>{CHANNEL_LABELS[r.channel] ? t(CHANNEL_LABELS[r.channel]) : r.channel}</td>
                    <td className="py-2 pr-3" data-label={t('Event')}><span className="font-mono text-xs">{r.eventKey}</span>{r.isTest && <Chip className="ml-2 bg-[#d9c99f]/15 text-[#d9c99f]">{t('test')}</Chip>}</td>
                    <td className="py-2 pr-3 text-[hsl(var(--lux-muted))]" data-label={t('To')}>{r.userName ?? '—'}{r.recipient ? ` · ${r.recipient}` : ''}</td>
                    <td className="py-2 pr-3" data-label={t('Status')}><Chip className={STATUS_CLS[r.status]}>{t(STATUS_LABEL[r.status] ?? r.status)}</Chip>{r.error && <span className="ml-2 text-xs text-[#ff8a8a]">{r.error}</span>}</td>
                    <td className="tnum py-2 text-[hsl(var(--lux-muted))]" data-label={t('When')}>{r.provider ? `${r.provider} · ` : ''}{time(r.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t('Event catalogue')}</h2>
        {byCategory.map(({ c, events }) => (
          <details key={c} className="panel p-5" open={c === CATEGORIES[0]}>
            <summary className="cursor-pointer font-bold">{t(c)} <span className="font-normal text-[hsl(var(--lux-muted))]">· {t('{n} events', { n: events.length })}</span></summary>
            <ul className="mt-3 divide-y divide-white/[0.06]">
              {events.map((e) => (
                <li key={e.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{t(e.name)} {e.mandatory && <Chip className="ml-1 bg-[#eb6263]/15 text-[#ff8a8a]">{t('mandatory')}</Chip>}</p>
                    <p className="font-mono text-xs text-[hsl(var(--lux-faint))]">{e.key}</p>
                    <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{e.sample.title}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cn('mr-1 text-xs', SEVERITY_CLS[e.severity])}>{t(e.severity)}</span>
                    {e.channels.map((ch) => <Chip key={ch}>{t(CHANNEL_LABELS[ch])}</Chip>)}
                  </div>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </div>
  );
}
