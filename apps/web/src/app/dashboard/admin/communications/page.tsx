'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, Send } from 'lucide-react';
import { CATEGORIES, CHANNEL_LABELS, type Channel, type CommsEvent } from '@3jn/shared/comms';
import { apiRequest } from '@/lib/api-client';
import { StatTile } from '@/components/charts';
import { cn } from '@/lib/utils';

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

const Chip = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-semibold', className ?? 'bg-white/[0.07] text-[hsl(var(--lux-text)/0.85)]')}>{children}</span>
);
const time = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function CommunicationsPage() {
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

  if (error && !data) return <p className="panel p-6 text-[#ff8a8a]">{error}</p>;
  if (!data) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const t = data.totals;
  const maxEvents = Math.max(...data.channels.map((c) => c.events), 1);

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow">Communications</p>
        <h1 className="font-display mt-2 text-4xl">One event engine, every channel.</h1>
        <p className="mt-2 max-w-3xl text-[hsl(var(--lux-muted))]">Every message the platform sends is an event below, fanned out to in-app, email, SMS, WhatsApp and push. Mandatory notices (security, money, compliance) ignore users&apos; opt-outs. Channels without a provider record attempts as sandbox, so every flow stays testable.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Catalogue events" value={t.events} note={`${t.categories} categories`} accent="var(--viz-1)" />
        <StatTile label="Mandatory notices" value={t.mandatory} note="bypass user opt-outs" accent="var(--viz-5)" />
        <StatTile label="Messages delivered" value={t.delivered} note={`of ${t.attempted} attempted · 30 days`} accent="var(--viz-3)" />
        <StatTile label="Channels live" value={t.channelsWired.length} note={t.channelsWired.map((c) => CHANNEL_LABELS[c].toLowerCase()).join(' · ')} accent="var(--viz-2)" />
      </div>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">Channel coverage</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">How many events use each channel, and what happened in the last 30 days.</p>
        <div className="mt-5 space-y-4">
          {data.channels.map((c) => (
            <div key={c.channel}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">{CHANNEL_LABELS[c.channel]} <span className={cn('ml-1 text-xs font-normal', c.wired ? 'text-[#5ee6a0]' : 'text-[hsl(var(--lux-muted))]')}>{c.wired ? `live · ${c.provider}` : 'not set up: sandbox only'}</span></span>
                <span className="tnum text-[hsl(var(--lux-muted))]">{c.events} events · {c.sent} sent{c.sandbox ? ` · ${c.sandbox} sandbox` : ''}{c.failed ? ` · ${c.failed} failed` : ''}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/[0.06]"><div className="h-2 rounded-full" style={{ width: `${(c.events / maxEvents) * 100}%`, background: c.wired ? 'var(--viz-1)' : 'hsl(var(--lux-muted) / 0.5)' }} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">Template check</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">Preview the branded email exactly as recipients get it, or fire any event to yourself on all its channels.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={event} onChange={(e) => { setEvent(e.target.value); setTest(null); }} className="field min-w-[16rem] flex-1" aria-label="Event">
            {byCategory.map(({ c, events }) => (
              <optgroup key={c} label={c}>
                {events.map((e) => <option key={e.key} value={e.key}>{e.name} · {e.key}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" onClick={() => setPreview((v) => !v)} className="btn-ghost !h-11"><Eye size={16} /> {preview ? 'Hide email' : 'Preview email'}</button>
          <button type="button" onClick={verifyEmail} disabled={checking} className="btn-ghost !h-11">{checking ? <Loader2 size={16} className="animate-spin" /> : 'Test email connection'}</button>
          <button type="button" onClick={sendTest} disabled={sending} className="btn-gold !h-11">{sending ? <Loader2 size={16} className="animate-spin" /> : <><Send size={16} /> Send test to me</>}</button>
        </div>
        {smtp && (
          <p className={cn('mt-3 text-sm', smtp.ok ? 'text-[#5ee6a0]' : 'text-[#ff8a8a]')}>
            {smtp.ok ? `Mail server login works (${smtp.user} at ${smtp.host}:${smtp.port}).` : `Mail server check failed: ${smtp.error}`}
          </p>
        )}
        {selected && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className={SEVERITY_CLS[selected.severity]}>{selected.severity}</span>
            {selected.mandatory && <Chip className="bg-[#eb6263]/15 text-[#ff8a8a]">mandatory</Chip>}
            {selected.channels.map((c) => <Chip key={c}>{CHANNEL_LABELS[c]}</Chip>)}
            <span className="text-[hsl(var(--lux-muted))]">to {selected.audience === 'staff' ? 'staff' : selected.audience === 'user' ? 'any user' : `${selected.audience}s`}</span>
          </p>
        )}
        {test && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {test.map((d) => (
              <li key={d.channel} className="flex flex-wrap items-center gap-2">
                <span className="w-20 font-semibold">{CHANNEL_LABELS[d.channel]}</span>
                <Chip className={STATUS_CLS[d.status]}>{STATUS_LABEL[d.status] ?? d.status}</Chip>
                <span className="text-[hsl(var(--lux-muted))]">{[d.provider, d.recipient].filter(Boolean).join(' · ')}{d.error ? ` · ${d.error}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {preview && <iframe title="Email preview" src={`/api/v1/admin/comms/preview?event=${encodeURIComponent(event)}`} className="mt-5 h-[560px] w-full rounded-2xl border hairline bg-white" />}
      </section>

      <section className="panel p-6">
        <h2 className="text-lg font-bold">Recent deliveries</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">Every event × channel × recipient, newest first.</p>
        {data.recent.length === 0 ? (
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">Nothing sent yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="stack-sm w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
                <tr><th className="py-2 pr-3">Channel</th><th className="py-2 pr-3">Event</th><th className="py-2 pr-3">To</th><th className="py-2 pr-3">Status</th><th className="py-2">When</th></tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id} className="border-t hairline">
                    <td className="py-2 pr-3 font-semibold" data-label="Channel">{CHANNEL_LABELS[r.channel] ?? r.channel}</td>
                    <td className="py-2 pr-3" data-label="Event"><span className="font-mono text-xs">{r.eventKey}</span>{r.isTest && <Chip className="ml-2 bg-[#d9c99f]/15 text-[#d9c99f]">test</Chip>}</td>
                    <td className="py-2 pr-3 text-[hsl(var(--lux-muted))]" data-label="To">{r.userName ?? '—'}{r.recipient ? ` · ${r.recipient}` : ''}</td>
                    <td className="py-2 pr-3" data-label="Status"><Chip className={STATUS_CLS[r.status]}>{STATUS_LABEL[r.status] ?? r.status}</Chip>{r.error && <span className="ml-2 text-xs text-[#ff8a8a]">{r.error}</span>}</td>
                    <td className="tnum py-2 text-[hsl(var(--lux-muted))]" data-label="When">{r.provider ? `${r.provider} · ` : ''}{time(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Event catalogue</h2>
        {byCategory.map(({ c, events }) => (
          <details key={c} className="panel p-5" open={c === CATEGORIES[0]}>
            <summary className="cursor-pointer font-bold">{c} <span className="font-normal text-[hsl(var(--lux-muted))]">· {events.length} events</span></summary>
            <ul className="mt-3 divide-y divide-white/[0.06]">
              {events.map((e) => (
                <li key={e.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{e.name} {e.mandatory && <Chip className="ml-1 bg-[#eb6263]/15 text-[#ff8a8a]">mandatory</Chip>}</p>
                    <p className="font-mono text-xs text-[hsl(var(--lux-faint))]">{e.key}</p>
                    <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{e.sample.title}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cn('mr-1 text-xs', SEVERITY_CLS[e.severity])}>{e.severity}</span>
                    {e.channels.map((ch) => <Chip key={ch}>{CHANNEL_LABELS[ch]}</Chip>)}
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
