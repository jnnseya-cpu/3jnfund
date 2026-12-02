'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, Check, ChevronDown, ChevronUp, Loader2, Play, RefreshCw, ShieldCheck, X, ArrowUp, ArrowDown } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { AuthWrapper } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { Donut, Legend, StatTile } from '@/components/charts';
import { cn } from '@/lib/utils';
import { useI18n, useT } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Translate = ReturnType<typeof useT>;

type ProviderId = 'anthropic' | 'openai' | 'gemini';
type Provider = { id: ProviderId; label: string; configured: boolean; enabled: boolean; model: string };
type Agent = { key: string; name: string; job: string; triggers: string; autoPolicy: string; autonomy: 'off' | 'recommend' | 'auto'; runs7d: number; applied7d: number; awaiting: number; failed7d: number };
type Usage = { provider: string; requests: number; failures: number; inputTokens: number; outputTokens: number; costUsd: number; avgLatencyMs: number };
type Overview = { providers: Provider[]; settings: { defaultOrder: ProviderId[] }; agents: Agent[]; usage: Usage[]; daily: { day: string; provider: string; n: number }[] };
type Run = {
  id: string; agent: string; trigger: string; subjectType: string | null; subjectId: string | null; status: string; provider: string | null; model: string | null;
  output: any; steps: { tool: string; ok: boolean; ms: number }[]; proposedAction: any; costUsd: number; error: string | null; createdAt: string;
};

/** Provider colours: fixed per provider (validated categorical slots). */
const PROVIDER_COLOR: Record<string, string> = { anthropic: 'var(--viz-2)', openai: 'var(--viz-3)', gemini: 'var(--viz-1)' };
const PROVIDER_SHORT: Record<string, string> = { anthropic: 'Claude', openai: 'ChatGPT', gemini: 'Gemini' };

const STATUS_STYLE: Record<string, string> = {
  AWAITING_APPROVAL: 'bg-[#d28e05]/20 text-[#f2b84b]',
  APPLIED: 'bg-[#0aac23]/20 text-[#53c556]',
  COMPLETED: 'bg-white/10 text-white/80',
  DISMISSED: 'bg-white/5 text-white/50',
  FAILED: 'bg-[#eb6263]/20 text-[#ff8a8a]',
  SKIPPED: 'bg-white/5 text-white/50',
  RUNNING: 'bg-[#338ced]/20 text-[#d9c99f]',
};
const label = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

function DailyChart({ daily }: { daily: Overview['daily'] }) {
  const { lang } = useI18n();
  const locale = localeOf(lang);
  const [tip, setTip] = useState<{ day: string; x: number } | null>(null);
  const days = useMemo(() => {
    const out: string[] = [];
    for (let i = 6; i >= 0; i--) out.push(new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10));
    return out;
  }, []);
  const providers: ProviderId[] = ['anthropic', 'openai', 'gemini'];
  const val = (d: string, p: string) => daily.find((x) => x.day === d && x.provider === p)?.n ?? 0;
  const max = Math.max(1, ...days.map((d) => providers.reduce((s, p) => s + val(d, p), 0)));
  const H = 160;
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <div className="flex h-[180px] items-end gap-3 border-b border-[var(--viz-grid)] pb-px">
        {days.map((d, i) => {
          const total = providers.reduce((s, p) => s + val(d, p), 0);
          return (
            <div key={d} className="flex h-full flex-1 cursor-default flex-col justify-end" onMouseEnter={() => setTip({ day: d, x: i })}>
              <div className="flex flex-col-reverse gap-[2px]">
                {providers.map((p) => {
                  const h = (val(d, p) / max) * H;
                  return h > 0 ? <div key={p} style={{ height: h, background: PROVIDER_COLOR[p] }} className="w-full first:rounded-b-sm last:rounded-t-[4px]" /> : null;
                })}
                {total === 0 && <div className="h-[2px] w-full bg-[var(--viz-grid)]" />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-3 text-center text-[0.7rem] text-[hsl(var(--lux-muted))]">
        {days.map((d) => <span key={d} className="flex-1">{new Date(d).toLocaleDateString(locale, { weekday: 'short' })}</span>)}
      </div>
      {tip && (
        <div className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 rounded-xl border border-white/10 bg-[#0b1122] px-3 py-2 text-xs shadow-xl" style={{ left: `${((tip.x + 0.5) / 7) * 100}%` }}>
          <p className="font-semibold">{new Date(tip.day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
          {providers.map((p) => <p key={p} className="tnum text-[hsl(var(--lux-muted))]">{PROVIDER_SHORT[p]}: {val(tip.day, p)}</p>)}
        </div>
      )}
    </div>
  );
}

function RunDetails({ run }: { run: Run }) {
  const t = useT();
  const o = run.output ?? {};
  return (
    <div className="mt-4 grid gap-4 border-t hairline pt-4 text-sm lg:grid-cols-2">
      <div className="space-y-3">
        {o.summary && <p className="text-[hsl(var(--lux-text)/0.85)]">{o.summary}</p>}
        {Array.isArray(o.checks) && (
          <ul className="space-y-1.5">
            {o.checks.map((c: any, i: number) => (
              <li key={i} className="flex gap-2">
                <span className={cn('mt-0.5 shrink-0 rounded px-1.5 text-[0.65rem] font-bold uppercase', c.result === 'pass' ? 'bg-[#0aac23]/25 text-[#53c556]' : c.result === 'fail' ? 'bg-[#eb6263]/25 text-[#ff8a8a]' : 'bg-[#d28e05]/25 text-[#f2b84b]')}>{t(String(c.result))}</span>
                <span><strong>{c.check}.</strong> <span className="text-[hsl(var(--lux-muted))]">{c.detail}</span></span>
              </li>
            ))}
          </ul>
        )}
        {Array.isArray(o.issues) && o.issues.length > 0 && (
          <ul className="space-y-1.5">
            {o.issues.map((x: any, i: number) => (
              <li key={i}><strong className="capitalize">{x.severity}</strong> · {x.field}: {x.problem} <span className="text-[hsl(var(--lux-muted))]">{t('Fix:')} {x.fix}</span></li>
            ))}
          </ul>
        )}
        {Array.isArray(o.riskFlags) && o.riskFlags.length > 0 && <p className="text-[#f2b84b]">{t('Flags:')} {o.riskFlags.join(' · ')}</p>}
        {Array.isArray(o.risks) && <p><strong>{t('Risks:')}</strong> {o.risks.join(' · ') || t('none')}</p>}
        {Array.isArray(o.recommendedActions) && <p><strong>{t('Actions:')}</strong> {o.recommendedActions.join(' · ')}</p>}
        {run.error && <p className="text-[#ff8a8a]">{run.error}</p>}
      </div>
      <div className="space-y-2 text-xs text-[hsl(var(--lux-muted))]">
        <p>{t('Provider:')} <span className="text-white">{run.provider ? `${PROVIDER_SHORT[run.provider] ?? run.provider} · ${run.model}` : '—'}</span></p>
        <p>{t('Cost:')} <span className="tnum text-white">${run.costUsd.toFixed(4)}</span> · {t('Trigger:')} {run.trigger}</p>
        {run.steps.length > 0 && (
          <div>
            <p className="mb-1">{t('Tools used:')}</p>
            <div className="flex flex-wrap gap-1.5">
              {run.steps.map((s, i) => (
                <span key={i} className={cn('rounded-full px-2 py-0.5 font-mono', s.ok ? 'bg-white/10 text-white/80' : 'bg-[#eb6263]/20 text-[#ff8a8a]')}>{s.tool} · {s.ms}ms</span>
              ))}
            </div>
          </div>
        )}
        {run.proposedAction && <p>{t('Proposed:')} <span className="text-white">{describeAction(run.proposedAction, t)}</span></p>}
      </div>
    </div>
  );
}

function describeAction(a: any, t: Translate) {
  switch (a?.type) {
    case 'kyc.review': return a.status === 'APPROVED' ? t('Approve identity verification') : t('Reject identity verification');
    case 'project.decision': return a.decision === 'LIVE' ? t('Publish the project') : a.decision === 'REJECTED' ? t('Reject the project') : t('Ask the founder for changes');
    case 'notify.users': return t('Notify {n} investors', { n: a.userIds?.length ?? 0 });
    case 'notify.staff': return t('Send the briefing to staff');
    default: return t('No action');
  }
}

function headlineOf(run: Run, t: Translate) {
  const o = run.output ?? {};
  if (o.recommendation) return `${t(label(o.recommendation))}${typeof o.confidence === 'number' ? ` · ${t('{n}% confident', { n: Math.round(o.confidence * 100) })}` : ''}${typeof o.readinessScore === 'number' ? ` · ${t('readiness {n}/100', { n: o.readinessScore })}` : ''}`;
  if (o.headline) return o.headline;
  if (o.status) return t('Status: {status}', { status: o.status });
  return run.error ?? '—';
}

function AiControlCentre() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const { toast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [filter, setFilter] = useState<'AWAITING_APPROVAL' | ''>('AWAITING_APPROVAL');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, r] = await Promise.all([
      apiRequest<Overview>('/admin/ai'),
      apiRequest<{ runs: Run[] }>(`/admin/agents/runs?limit=60${filter ? `&status=${filter}` : ''}`),
    ]);
    setData(o);
    setRuns(r.runs);
  }, [filter]);

  useEffect(() => {
    load().catch((e) => toast({ variant: 'destructive', title: t('Could not load'), description: t(e.message) }));
  }, [load, toast, t]);

  async function save(body: unknown, msg: string) {
    try {
      await apiRequest('/admin/ai', { method: 'PUT', body });
      toast({ title: msg });
      await load();
    } catch (e) {
      toast({ variant: 'destructive', title: t('Not saved'), description: e instanceof Error ? t(e.message) : '' });
    }
  }

  async function decide(run: Run, approve: boolean) {
    setBusy(run.id);
    try {
      await apiRequest(`/admin/agents/runs/${run.id}/decision`, { method: 'POST', body: { approve } });
      toast({ title: approve ? t('Approved and applied') : t('Dismissed') });
      await load();
    } catch (e) {
      toast({ variant: 'destructive', title: t('Could not apply'), description: e instanceof Error ? t(e.message) : '' });
    } finally {
      setBusy(null);
    }
  }

  async function runNow(key: string) {
    setBusy(key);
    try {
      await apiRequest(`/admin/agents/${key}/run`, { method: 'POST', body: {} });
      toast({ title: t('Agent run finished') });
      setFilter('');
      await load();
    } catch (e) {
      toast({ variant: 'destructive', title: t('Run failed'), description: e instanceof Error ? t(e.message) : '' });
    } finally {
      setBusy(null);
    }
  }

  if (!data) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const totals = data.usage.reduce((a, u) => ({ requests: a.requests + u.requests, failures: a.failures + u.failures, cost: a.cost + u.costUsd }), { requests: 0, failures: 0, cost: 0 });
  const awaiting = data.agents.reduce((s, a) => s + a.awaiting, 0);
  const order = data.settings.defaultOrder;
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    save({ defaultOrder: next }, t('Provider order saved'));
  };

  return (
    <div className="lux">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow"><Bot size={14} /> {t('AI operations')}</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('AI Control Centre')}</h1>
          <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('Agents run the day-to-day work. You decide how much they can do on their own, and approve anything sensitive.')}</p>
        </div>
        <button onClick={() => load()} className="btn-ghost !h-10 self-start sm:self-auto"><RefreshCw size={15} /> {t('Refresh')}</button>
      </header>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label={t('Waiting for you')} value={awaiting} note={t('Agent proposals to approve')} accent="var(--viz-4)" />
        <StatTile label={t('AI requests (7 days)')} value={totals.requests.toLocaleString(locale)} note={t('{n} failed or fell over to another provider', { n: totals.failures })} accent="var(--viz-1)" />
        <StatTile label={t('Agent runs (7 days)')} value={data.agents.reduce((s, a) => s + a.runs7d, 0)} note={t('{n} actions applied', { n: data.agents.reduce((s, a) => s + a.applied7d, 0) })} accent="var(--viz-3)" />
        <StatTile label={t('AI cost (7 days)')} value={`$${totals.cost.toFixed(2)}`} note={t('Where prices are set')} accent="var(--viz-2)" />
      </div>

      {/* Providers */}
      <section className="mt-10 grid gap-4 lg:grid-cols-12">
        <div className="panel p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold">{t('Requests per day by provider')}</h2>
            <span className="text-xs text-[hsl(var(--lux-muted))]">{t('Successful requests, last 7 days')}</span>
          </div>
          <div className="mt-6"><DailyChart daily={data.daily} /></div>
          <div className="mt-4 flex flex-wrap gap-4 text-xs">
            {(['anthropic', 'openai', 'gemini'] as const).map((p) => (
              <span key={p} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: PROVIDER_COLOR[p] }} />{PROVIDER_SHORT[p]}</span>
            ))}
          </div>
        </div>
        <div className="panel flex items-center gap-6 p-6 lg:col-span-5">
          <Donut
            size={150}
            thickness={16}
            label={t('Share of AI requests by provider')}
            data={(['anthropic', 'openai', 'gemini'] as const).map((p) => ({ key: p, label: PROVIDER_SHORT[p], value: data.usage.find((u) => u.provider === p)?.requests ?? 0, color: PROVIDER_COLOR[p] }))}
            format={(v) => t('{n} requests', { n: v })}
            center={<><span className="tnum text-2xl font-extrabold">{totals.requests}</span><span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('requests')}</span></>}
          />
          <div className="flex-1">
            <h2 className="mb-3 text-lg font-bold">{t('Provider share')}</h2>
            <Legend items={(['anthropic', 'openai', 'gemini'] as const).map((p) => ({ label: PROVIDER_SHORT[p], color: PROVIDER_COLOR[p], value: String(data.usage.find((u) => u.provider === p)?.requests ?? 0) }))} />
          </div>
        </div>
      </section>

      <section className="mt-4 grid gap-4 md:grid-cols-3">
        {order.concat(data.providers.map((p) => p.id).filter((id) => !order.includes(id))).map((id, i) => {
          const p = data.providers.find((x) => x.id === id)!;
          const u = data.usage.find((x) => x.provider === id);
          const status = !p.configured ? 'No API key' : !p.enabled ? 'Disabled' : 'Connected';
          return (
            <div key={id} className="panel relative overflow-hidden p-6">
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: PROVIDER_COLOR[id] }} />
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('Priority {n}', { n: i + 1 })}</p>
                  <h3 className="mt-1 text-xl font-extrabold">{p.label}</h3>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', status === 'Connected' ? 'bg-[#0aac23]/20 text-[#53c556]' : 'bg-white/10 text-white/60')}>{t(status)}</span>
              </div>
              <label className="mt-4 block text-xs text-[hsl(var(--lux-muted))]">
                {t('Model')}
                <input
                  defaultValue={p.model}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== p.model && save({ providers: { [id]: { model: e.target.value.trim() } } }, t('{provider} model saved', { provider: PROVIDER_SHORT[id] }))}
                  className="field mt-1 w-full font-mono !text-sm"
                />
              </label>
              <dl className="tnum mt-4 grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-[hsl(var(--lux-faint))]">{t('Requests')}</dt><dd className="font-bold">{u?.requests ?? 0}</dd></div>
                <div><dt className="text-[hsl(var(--lux-faint))]">{t('Failed')}</dt><dd className="font-bold">{u?.failures ?? 0}</dd></div>
                <div><dt className="text-[hsl(var(--lux-faint))]">{t('Avg time')}</dt><dd className="font-bold">{u?.avgLatencyMs ? `${(u.avgLatencyMs / 1000).toFixed(1)}s` : '—'}</dd></div>
              </dl>
              <div className="mt-4 flex items-center justify-between border-t hairline pt-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={p.enabled} onChange={(e) => save({ providers: { [id]: { enabled: e.target.checked } } }, e.target.checked ? t('Provider enabled') : t('Provider disabled'))} className="h-4 w-4 accent-[#d9c99f]" />
                  {t('Use this provider')}
                </label>
                {order.includes(id) && (
                  <div className="flex gap-1">
                    <button disabled={i === 0} onClick={() => move(order.indexOf(id), -1)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-30" aria-label={t('Move up')}><ArrowUp size={15} /></button>
                    <button disabled={order.indexOf(id) === order.length - 1} onClick={() => move(order.indexOf(id), 1)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-30" aria-label={t('Move down')}><ArrowDown size={15} /></button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>
      <p className="mt-3 text-xs text-[hsl(var(--lux-muted))]">{t('If a provider is down, rate-limited or has no key, the next one in priority order takes over automatically. API keys are set as server secrets (ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY), never stored in the database.')}</p>

      {/* Agents */}
      <section className="mt-12">
        <h2 className="font-display text-3xl">{t('Agents')}</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {data.agents.map((a) => (
            <div key={a.key} className="panel p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-xl font-extrabold">{a.name}</h3>
                  <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{a.job}</p>
                  <p className="mt-1 text-xs text-[hsl(var(--lux-faint))]">{t('Runs on:')} {a.triggers}</p>
                </div>
                {a.awaiting > 0 && <span className="shrink-0 rounded-full bg-[#d28e05]/20 px-2.5 py-1 text-xs font-bold text-[#f2b84b]">{t('{n} waiting', { n: a.awaiting })}</span>}
              </div>
              <div className="mt-5 flex gap-1 rounded-full border hairline bg-[hsl(var(--lux-ink-3)/0.6)] p-1" role="group" aria-label={t('{name} autonomy', { name: a.name })}>
                {(['off', 'recommend', 'auto'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => m !== a.autonomy && save({ agents: { [a.key]: { autonomy: m } } }, m === 'auto' ? t('{name}: acts on its own', { name: a.name }) : m === 'recommend' ? t('{name}: recommends, you approve', { name: a.name }) : t('{name}: switched off', { name: a.name }))}
                    aria-pressed={a.autonomy === m}
                    className={cn('flex-1 rounded-full py-2 text-sm font-bold transition-colors', a.autonomy === m ? 'bg-white text-[#0a0f1e]' : 'text-white/70 hover:text-white')}
                  >
                    {m === 'off' ? t('Off') : m === 'recommend' ? t('Recommend') : t('Auto')}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[hsl(var(--lux-muted))]"><ShieldCheck size={12} className="mr-1 inline" />{t('Auto:')} {a.autoPolicy}</p>
              <div className="tnum mt-4 flex items-center justify-between border-t hairline pt-4 text-xs">
                <span className="text-[hsl(var(--lux-muted))]">{t('7 days:')} <strong className="text-white">{a.runs7d}</strong> {t('runs')} · <strong className="text-white">{a.applied7d}</strong> {t('applied')} · <strong className={a.failed7d ? 'text-[#ff8a8a]' : 'text-white'}>{a.failed7d}</strong> {t('failed')}</span>
                {a.key === 'ops-monitor' && (
                  <button onClick={() => runNow(a.key)} disabled={busy === a.key} className="btn-ghost !h-8 !px-3 !text-xs">
                    {busy === a.key ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} {t('Run now')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Runs */}
      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-3xl">{filter ? t('Waiting for approval') : t('Recent agent work')}</h2>
          <div className="flex gap-2">
            <button className="chip" aria-pressed={filter === 'AWAITING_APPROVAL'} onClick={() => setFilter('AWAITING_APPROVAL')}>{t('Waiting')}</button>
            <button className="chip" aria-pressed={filter === ''} onClick={() => setFilter('')}>{t('All runs')}</button>
          </div>
        </div>
        <div className="mt-5 space-y-3">
          {runs.length === 0 && <div className="panel p-10 text-center text-[hsl(var(--lux-muted))]">{filter ? t('Nothing waiting. The agents are on top of it.') : t('No agent runs yet.')}</div>}
          {runs.map((r) => {
            const agent = data.agents.find((a) => a.key === r.agent);
            return (
              <div key={r.id} className="panel p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', STATUS_STYLE[r.status] ?? 'bg-white/10')}>{t(label(r.status))}</span>
                  <span className="font-bold">{agent?.name ?? r.agent}</span>
                  <span className="text-sm text-[hsl(var(--lux-muted))]">{headlineOf(r, t)}</span>
                  <span className="ml-auto text-xs text-[hsl(var(--lux-faint))]">{new Date(r.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {r.status === 'AWAITING_APPROVAL' && (
                    <>
                      <button onClick={() => decide(r, true)} disabled={busy === r.id} className="btn-gold !h-9 !px-4 !text-sm">
                        {busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {describeAction(r.proposedAction, t)}
                      </button>
                      <button onClick={() => decide(r, false)} disabled={busy === r.id} className="btn-ghost !h-9 !px-4 !text-sm"><X size={14} /> {t('Dismiss')}</button>
                    </>
                  )}
                  <button onClick={() => setOpen(open === r.id ? null : r.id)} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f]">
                    {open === r.id ? <>{t('Hide details')} <ChevronUp size={14} /></> : <>{t('Details')} <ChevronDown size={14} /></>}
                  </button>
                </div>
                {open === r.id && <RunDetails run={r} />}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function AiControlCentrePage() {
  return (
    <AuthWrapper roles={['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR']}>
      <AiControlCentre />
    </AuthWrapper>
  );
}
