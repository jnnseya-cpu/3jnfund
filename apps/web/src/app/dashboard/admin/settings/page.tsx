'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CircleDashed, Loader2, PauseCircle, PlayCircle, RefreshCw, Settings } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { useT } from '@/lib/i18n';
import { providerFeeFor, PROVIDER_FEE_LABEL, type FeeMethod, type ProviderFees } from '@3jn/shared/payment-fees';

type Integration = { area: string; name: string; on: boolean; detail: string; settings: string };
type Controls = { investmentsPaused: boolean; pauseMessage: string };
type Data = { controls: Controls; integrations: Integration[]; rules: [string, string][]; providerFees: ProviderFees };

/**
 * Platform settings: what is really connected (read live from the server),
 * the fixed rules every deal follows, and the one switch staff can change here.
 * Keys and passwords are never typed in this page: they live in the hosting settings (Vercel).
 */
export default function PlatformSettingsPage() {
  const { toast } = useToast();
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError(null);
    apiRequest<Data>('/admin/platform')
      .then((d) => { setData(d); setMessage(d.controls.pauseMessage); })
      .catch((e) => setError(e instanceof Error ? t(e.message) : t('Could not load the settings.')));
  }, [t]);
  useEffect(() => load(), [load]);

  const setPaused = async (investmentsPaused: boolean) => {
    setSaving(true);
    try {
      const r = await apiRequest<{ controls: Controls }>('/admin/platform', { method: 'PUT', body: { investmentsPaused, pauseMessage: message } });
      setData((d) => (d ? { ...d, controls: r.controls } : d));
      toast({ title: investmentsPaused ? t('New investments paused') : t('New investments open again') });
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (error) return <p className="panel p-6 text-[#ff8a8a]">{error}</p>;
  if (!data) return <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const areas = [...new Set(data.integrations.map((i) => i.area))];
  const paused = data.controls.investmentsPaused;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow"><Settings size={13} /> {t('Platform settings')}</p>
          <h1 className="font-display mt-2 text-4xl">{t('How the platform is set up')}</h1>
          <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('Connections are read live from the server. Keys and passwords are added in the hosting settings (Vercel → Project → Settings → Environment Variables), then redeploy. They are never shown here.')}</p>
        </div>
        <button type="button" onClick={load} className="btn-ghost !h-10"><RefreshCw size={15} /> {t('Refresh')}</button>
      </header>

      <section className="panel space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t('New investments')}</h2>
            <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Pause during maintenance or an incident. Existing investments, payouts and refunds carry on.')}</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 font-semibold ${paused ? 'text-[#f2b84b]' : 'text-[#5ee6a0]'}`}>
            {paused ? <PauseCircle size={16} /> : <PlayCircle size={16} />} {paused ? t('Paused') : t('Open')}
          </span>
        </div>
        <label className="block text-sm">
          <span className="text-[hsl(var(--lux-muted))]">{t('Message investors see while paused (optional)')}</span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300} placeholder={t('New investments are paused for a short while. Please try again later.')} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2" />
        </label>
        <button type="button" disabled={saving} onClick={() => setPaused(!paused)} className={paused ? 'btn-primary' : 'btn-ghost'}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : paused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
          {paused ? t('Open new investments') : t('Pause new investments')}
        </button>
      </section>

      <ProviderFeesEditor initial={data.providerFees} />

      {areas.map((area) => (
        <section key={area} className="space-y-3">
          <h2 className="text-lg font-semibold">{t(area)}</h2>
          <div className="panel divide-y divide-[hsl(var(--lux-line))]">
            {data.integrations.filter((i) => i.area === area).map((i) => (
              <div key={i.name} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{t(i.name)}</p>
                  <p className="text-sm text-[hsl(var(--lux-muted))]">{t(i.detail)}</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-[hsl(var(--lux-faint))]">{i.settings}</p>
                </div>
                <span className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold ${i.on ? 'text-[#5ee6a0]' : 'text-[hsl(var(--lux-muted))]'}`}>
                  {i.on ? <CheckCircle2 size={15} /> : <CircleDashed size={15} />} {i.on ? t('On') : t('Not set up')}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('Fixed rules')}</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">{t('These are part of the Terms and are enforced by the server on every deal. Changing them is a code and Terms change, not a switch.')}</p>
        <div className="panel divide-y divide-[hsl(var(--lux-line))]">
          {data.rules.map(([k, v]) => (
            <div key={k} className="flex flex-wrap justify-between gap-2 p-4 text-sm"><span className="text-[hsl(var(--lux-muted))]">{t(k)}</span><span className="font-semibold">{t(v)}</span></div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** The card and mobile-money rates added on top of every payment, so provider fees never come out of 3JN's 2%. */
function ProviderFeesEditor({ initial }: { initial: ProviderFees }) {
  const t = useT();
  const { toast } = useToast();
  const [fees, setFees] = useState<ProviderFees>(initial);
  const [saving, setSaving] = useState(false);
  const set = (m: FeeMethod, k: 'pct' | 'fixed', v: string) => setFees((f) => ({ ...f, [m]: { ...f[m], [k]: Number(v) } }));
  const save = async () => {
    setSaving(true);
    try {
      const r = await apiRequest<{ providerFees: ProviderFees }>('/admin/platform', { method: 'PATCH', body: fees });
      setFees(r.providerFees);
      toast({ title: t('Provider fees saved') });
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="panel space-y-4 p-6">
      <div>
        <h2 className="text-lg font-semibold">{t('Card and mobile-money fees')}</h2>
        <p className="text-sm text-[hsl(var(--lux-muted))]">{t("Added on top of every payment (investments, AI credits and revenue-share payments), so the provider's fee never comes out of the 2%. Enter the rates from your Stripe and BitriPay contracts, and the mobile-money operator charge for KODA payments. They are not refunded if a raise fails.")}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {(Object.keys(PROVIDER_FEE_LABEL) as FeeMethod[]).map((m) => (
          <div key={m} className="rounded-2xl bg-white/[0.03] p-4 text-sm">
            <p className="font-semibold">{t(PROVIDER_FEE_LABEL[m])}</p>
            <div className="mt-3 flex gap-2">
              <label className="flex-1"><span className="text-xs text-[hsl(var(--lux-muted))]">{t('Percent')}</span><input type="number" step="0.01" min={0} max={20} value={fees[m].pct} onChange={(e) => set(m, 'pct', e.target.value)} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2" /></label>
              <label className="flex-1"><span className="text-xs text-[hsl(var(--lux-muted))]">{t('Fixed (USD)')}</span><input type="number" step="0.01" min={0} max={5} value={fees[m].fixed} onChange={(e) => set(m, 'fixed', e.target.value)} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2" /></label>
            </div>
            <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">{t('On a $510 payment: + ${fee}', { fee: providerFeeFor(510, fees[m]).toFixed(2) })}</p>
          </div>
        ))}
      </div>
      <button type="button" disabled={saving} onClick={save} className="btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : null} {t('Save fees')}</button>
    </section>
  );
}
