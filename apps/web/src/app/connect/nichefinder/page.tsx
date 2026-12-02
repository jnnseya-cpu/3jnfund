'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Link2, Loader2, ShieldCheck } from 'lucide-react';
import { LuxNav } from '@/components/landing/nav';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { formatMoney } from '@/components/charts';

type Raise = { projectId: string; title: string; raised: number; currency: string; connected: boolean; linkedByNicheFinder: boolean };

/**
 * Niche Finder sends a founder here to connect their 3JN Fund raise ("Connect your 3JN Fund raise").
 * The founder signs in, chooses one of their raises that reached its goal, approves, and goes back to
 * Niche Finder with the connection. Only raises that reached their goal can be connected.
 */
function ConnectNicheFinder() {
  const { t } = useI18n();
  const params = useSearchParams();
  const returnTo = params.get('return_to') ?? '';
  const state = params.get('state') ?? '';
  const { user, loading } = useAuth();
  const [data, setData] = useState<{ raises: Raise[]; returnToValid: boolean | null } | null>(null);
  const [chosen, setChosen] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Not signed in: sign in first, then come back here with Niche Finder's details intact.
  useEffect(() => {
    if (loading || user) return;
    const here = `/connect/nichefinder?${params.toString()}`;
    window.location.replace(`/login?next=${encodeURIComponent(here)}`);
  }, [loading, user, params]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ raises: Raise[]; returnToValid: boolean | null }>(`/partners/nichefinder/handoff${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`)
      .then((d) => {
        setData(d);
        if (d.raises.length === 1) setChosen(d.raises[0].projectId);
      })
      .catch((e) => setError(e instanceof Error ? t(e.message) : t('Please try again.')));
  }, [user, returnTo, t]);

  async function connect() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiRequest<{ url: string }>('/partners/nichefinder/handoff', { method: 'POST', body: { projectId: chosen, ...(returnTo ? { returnTo, state } : {}) } });
      window.location.href = r.url;
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Please try again.'));
      setBusy(false);
    }
  }

  function cancel() {
    if (data?.returnToValid && returnTo) {
      const u = new URL(returnTo);
      u.searchParams.set('error', 'access_denied');
      if (state) u.searchParams.set('state', state);
      window.location.href = u.toString();
    } else {
      window.location.href = '/dashboard';
    }
  }

  const badReturn = Boolean(returnTo) && data?.returnToValid === false;

  return (
    <div className="lux min-h-screen">
      <LuxNav />
      <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 pb-20 pt-32">
        <div>
          <p className="eyebrow"><Link2 size={13} /> {t('Connect to Niche Finder')}</p>
          <h1 className="font-display mt-3 text-4xl leading-tight">{t('Take your funded business to the next stage.')}</h1>
          <p className="mt-3 leading-relaxed text-[hsl(var(--lux-muted))]">
            {t('Niche Finder takes over where your raise ends: go-to-market, setting up and running the business. Its tools use your Niche Finder credits; 3JN Fund charges nothing for the connection.')}
          </p>
        </div>

        {!user || (!data && !error) ? (
          <div className="flex h-32 items-center justify-center"><Loader2 className="animate-spin" /></div>
        ) : badReturn ? (
          <p role="alert" className="panel p-5 text-sm">{t('This connection request did not come from Niche Finder, so nothing will be shared. Start again from your Niche Finder account.')}</p>
        ) : data && data.raises.length === 0 ? (
          <div className="panel space-y-3 p-5 text-sm">
            <p className="font-semibold">{t('Niche Finder is for founders whose raise reached its goal.')}</p>
            <p className="text-[hsl(var(--lux-muted))]">{t('Once one of your raises reaches its goal, you can connect it here. Until then, keep building your raise on 3JN Fund.')}</p>
            <Link href="/dashboard" className="btn-ghost !h-10 !px-4 !text-sm">{t('Go to my dashboard')}</Link>
          </div>
        ) : data ? (
          <div className="panel space-y-5 p-5">
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-semibold">{t('Which raise do you want to connect?')}</legend>
              {data.raises.map((r) => (
                <label key={r.projectId} className="flex cursor-pointer items-center gap-3 rounded-xl border hairline p-3 hover:bg-white/[0.03]">
                  <input type="radio" name="raise" value={r.projectId} checked={chosen === r.projectId} onChange={() => setChosen(r.projectId)} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.title}</span>
                    <span className="block text-xs text-[hsl(var(--lux-muted))]">
                      {t('Raised {amount}', { amount: formatMoney(r.raised, r.currency) })}
                      {r.connected ? ` · ${t('already connected')}` : ''}
                    </span>
                  </span>
                  {r.connected && <CheckCircle2 size={16} className="text-[#53c556]" />}
                </label>
              ))}
            </fieldset>
            <p className="flex items-start gap-2 text-xs text-[hsl(var(--lux-muted))]">
              <ShieldCheck size={14} className="mt-0.5 shrink-0" />
              {t('Niche Finder will be able to read this raise: your business details, plan, forecasts, terms, results and risk assessment, with your name and email. You can disconnect at any time from your 3JN Fund dashboard.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={connect} disabled={!chosen || busy} className="btn-gold !h-11 !px-5 disabled:opacity-50">
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} {returnTo ? t('Connect and return to Niche Finder') : t('Connect to Niche Finder')}
              </button>
              <button type="button" onClick={cancel} disabled={busy} className="btn-ghost !h-11 !px-5">{t('Cancel')}</button>
            </div>
          </div>
        ) : null}
        {error && <p role="alert" className="text-sm text-[#ff8a8a]">{error}</p>}
      </main>
    </div>
  );
}

export default function ConnectNicheFinderPage() {
  return (
    <Suspense fallback={null}>
      <ConnectNicheFinder />
    </Suspense>
  );
}
