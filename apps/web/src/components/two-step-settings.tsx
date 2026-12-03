'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Download, Loader2, ShieldCheck, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { PasswordInput } from '@/components/password-input';

type Status = { enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number; required: boolean };

const input = 'h-11 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm outline-none focus:border-[hsl(var(--lux-gold))]';
const label = 'mb-1.5 block text-xs font-semibold text-[hsl(var(--lux-muted))]';

/** Account › Security: turn two-step sign-in (authenticator app) on or off, and manage recovery codes. */
export function TwoStepSettings() {
  const t = useT();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [step, setStep] = useState<'idle' | 'password' | 'scan' | 'codes' | 'disable' | 'renew'>('idle');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [secret, setSecret] = useState('');
  const [qr, setQr] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => apiRequest<Status>('/auth/2fa').then(setStatus).catch(() => undefined), []);
  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setPassword('');
    setCode('');
    setError(null);
    setBusy(false);
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const r = await apiRequest<{ secret: string; otpauthUrl: string }>('/auth/2fa/setup', { method: 'POST', body: { password } });
      setSecret(r.secret);
      setQr(await QRCode.toDataURL(r.otpauthUrl, { margin: 1, width: 220 }));
      setPassword('');
      setStep('scan');
    });

  const enable = () =>
    run(async () => {
      const r = await apiRequest<{ recoveryCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: { code } });
      setCodes(r.recoveryCodes);
      setCode('');
      setStep('codes');
      await Promise.all([load(), refreshUser()]);
    });

  const disable = () =>
    run(async () => {
      await apiRequest('/auth/2fa/disable', { method: 'POST', body: { password, code } });
      reset();
      setStep('idle');
      await Promise.all([load(), refreshUser()]);
    });

  const renew = () =>
    run(async () => {
      const r = await apiRequest<{ recoveryCodes: string[] }>('/auth/2fa/recovery-codes', { method: 'POST', body: { code } });
      setCodes(r.recoveryCodes);
      setCode('');
      setStep('codes');
      await load();
    });

  const copy = async () => {
    await navigator.clipboard.writeText(codes.join('\n')).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`3JN Fund recovery codes\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    a.download = '3jn-fund-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!status) return <p className="flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={14} /> {t('Loading…')}</p>;

  const err = error && <p role="alert" className="text-sm text-[hsl(var(--lux-danger))]">{error}</p>;
  const codeField = (
    <div>
      <label htmlFor="tfa-code" className={label}>{t('Code from your authenticator app')}</label>
      <input id="tfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.trim())} className={`${input} tracking-[0.3em]`} placeholder="123456" />
    </div>
  );
  const cancel = (
    <button type="button" onClick={() => { reset(); setStep('idle'); }} className="btn-ghost !h-10 !text-sm">{t('Cancel')}</button>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        {status.enabled ? <ShieldCheck className="mt-0.5 shrink-0 text-[#5ee6a0]" size={22} /> : <ShieldAlert className="mt-0.5 shrink-0 text-[#f2b84b]" size={22} />}
        <div>
          <h3 className="text-base font-semibold">{t('Two-step sign-in')}</h3>
          <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">
            {status.enabled
              ? t('On. Signing in asks for your password and a code from your authenticator app. {n} recovery codes left.', { n: status.recoveryCodesLeft })
              : t('Off. Turn it on so a stolen password alone cannot open your account. You need an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.')}
          </p>
          {status.required && !status.enabled && <p className="mt-2 text-sm font-semibold text-[#f2b84b]">{t('Staff accounts must turn this on before using staff tools.')}</p>}
        </div>
      </div>

      {step === 'idle' && (
        <div className="flex flex-wrap gap-3">
          {status.enabled ? (
            <>
              <button type="button" onClick={() => { reset(); setStep('renew'); }} className="btn-ghost !h-10 !text-sm">{t('New recovery codes')}</button>
              <button type="button" onClick={() => { reset(); setStep('disable'); }} className="btn-ghost !h-10 !text-sm">{t('Turn off')}</button>
            </>
          ) : (
            <button type="button" onClick={() => { reset(); setStep('password'); }} className="btn-gold !h-10 !text-sm">{t('Turn on two-step sign-in')}</button>
          )}
        </div>
      )}

      {step === 'password' && (
        <form onSubmit={(e) => { e.preventDefault(); start(); }} className="max-w-sm space-y-4">
          <div>
            <label htmlFor="tfa-pw" className={label}>{t('Confirm your password')}</label>
            <PasswordInput id="tfa-pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </div>
          {err}
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !password} className="btn-gold !h-10 !text-sm disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={14} /> : t('Continue')}</button>
            {cancel}
          </div>
        </form>
      )}

      {step === 'scan' && (
        <form onSubmit={(e) => { e.preventDefault(); enable(); }} className="max-w-md space-y-4">
          <p className="text-sm">{t('1. Scan this code with your authenticator app.')}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t('QR code for your authenticator app')} width={220} height={220} className="rounded-xl bg-white p-2" />
          <p className="text-xs text-[hsl(var(--lux-muted))]">
            {t('Cannot scan? Enter this key in the app instead:')} <code className="break-all font-mono text-white">{secret.match(/.{1,4}/g)?.join(' ')}</code>
          </p>
          <p className="text-sm">{t('2. Enter the 6-digit code the app shows.')}</p>
          {codeField}
          {err}
          <div className="flex gap-3">
            <button type="submit" disabled={busy || code.length < 6} className="btn-gold !h-10 !text-sm disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={14} /> : t('Turn on')}</button>
            {cancel}
          </div>
        </form>
      )}

      {step === 'codes' && (
        <div className="max-w-md space-y-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="text-[#5ee6a0]" size={18} /> {t('Save your recovery codes')}</p>
          <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Each code signs you in once if you lose your phone. Keep them somewhere safe, away from your password. They are shown only now.')}</p>
          <ul className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 font-mono text-sm">
            {codes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={copy} className="btn-ghost !h-10 !text-sm"><Copy size={14} /> {copied ? t('Copied') : t('Copy')}</button>
            <button type="button" onClick={download} className="btn-ghost !h-10 !text-sm"><Download size={14} /> {t('Download')}</button>
            <button type="button" onClick={() => { setCodes([]); setStep('idle'); }} className="btn-gold !h-10 !text-sm">{t('I have saved them')}</button>
          </div>
        </div>
      )}

      {step === 'disable' && (
        <form onSubmit={(e) => { e.preventDefault(); disable(); }} className="max-w-sm space-y-4">
          <div>
            <label htmlFor="tfa-pw2" className={label}>{t('Confirm your password')}</label>
            <PasswordInput id="tfa-pw2" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </div>
          {codeField}
          {err}
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !password || code.length < 6} className="btn-gold !h-10 !text-sm disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={14} /> : t('Turn off')}</button>
            {cancel}
          </div>
        </form>
      )}

      {step === 'renew' && (
        <form onSubmit={(e) => { e.preventDefault(); renew(); }} className="max-w-sm space-y-4">
          <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Your old recovery codes stop working.')}</p>
          {codeField}
          {err}
          <div className="flex gap-3">
            <button type="submit" disabled={busy || code.length < 6} className="btn-gold !h-10 !text-sm disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={14} /> : t('New recovery codes')}</button>
            {cancel}
          </div>
        </form>
      )}
    </div>
  );
}
