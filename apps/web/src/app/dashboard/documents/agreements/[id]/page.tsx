'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileSignature, Loader2, Printer, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Agreement = {
  id: string;
  title: string;
  status: 'PENDING_SIGNATURE' | 'SIGNED' | 'VOID';
  bodyHtml: string;
  contentHash: string;
  templateVersion: string;
  signerName: string | null;
  signedAt: string | null;
  signatureHash: string | null;
  project: string;
  slug: string;
  mine: boolean;
};

/** Read an agreement in full and sign it by typing your name. */
export default function AgreementPage() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [a, setA] = useState<Agreement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ agreement: Agreement }>(`/documents/agreements/${id}`)
      .then((r) => setA(r.agreement))
      .catch((e) => setError(e instanceof Error ? e.message : t('Something went wrong. Please try again.')));
  }, [id, t]);

  async function sign() {
    setBusy(true);
    setSignError(null);
    try {
      const r = await apiRequest<{ agreement: Pick<Agreement, 'status' | 'signedAt' | 'signerName' | 'signatureHash'> }>(`/documents/agreements/${id}/sign`, { method: 'POST', body: { fullName: name, agree } });
      setA((x) => (x ? { ...x, ...r.agreement } : x));
    } catch (e) {
      setSignError(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="panel p-6 text-[#ff8a8a]">{error}</p>;
  if (!a) return <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const when = a.signedAt ? new Date(a.signedAt).toLocaleString(localeOf(lang), { dateStyle: 'long', timeStyle: 'short' }) : '';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/dashboard/documents" className="inline-flex items-center gap-1 text-sm text-[hsl(var(--lux-muted))] hover:text-white"><ArrowLeft size={14} /> {t('Documents')}</Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow"><FileSignature size={13} /> {t('Agreement')}</p>
          <h1 className="font-display mt-2 text-3xl sm:text-4xl">{a.title}</h1>
        </div>
        <a href={`/api/v1/documents/agreements/${a.id}/print`} target="_blank" rel="noreferrer" className="btn-ghost !h-10"><Printer size={15} /> {t('Printable copy / PDF')}</a>
      </header>

      {lang !== 'en' && <p className="panel p-4 text-sm text-[hsl(var(--lux-muted))]">{t('This agreement is written in English, the language of the signed version.')}</p>}

      <article className="agreement-doc rounded-2xl bg-white p-6 text-[#111] shadow-xl sm:p-10" dangerouslySetInnerHTML={{ __html: a.bodyHtml }} />

      {a.status === 'SIGNED' ? (
        <div className="panel space-y-2 p-6">
          <p className="flex items-center gap-2 font-semibold text-[#53c556]"><CheckCircle2 size={18} /> {t('Signed by {name} on {date}', { name: a.signerName ?? '', date: when })}</p>
          <p className="break-all text-xs text-[hsl(var(--lux-faint))]">{t('Text fingerprint')}: {a.contentHash}</p>
          <p className="break-all text-xs text-[hsl(var(--lux-faint))]">{t('Signature fingerprint')}: {a.signatureHash}</p>
        </div>
      ) : a.status === 'VOID' ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">{t('This agreement was cancelled and cannot be signed.')}</p>
      ) : !a.mine ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">{t('Waiting for the other party to sign.')}</p>
      ) : user?.kycStatus !== 'APPROVED' ? (
        <p className="panel p-6">{t('Verify your identity before signing agreements.')} <Link href="/kyc" className="underline">{t('Verify now')}</Link></p>
      ) : (
        <div className="panel space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={18} /> {t('Sign electronically')}</h2>
          <label className="block text-sm">
            <span className="text-[hsl(var(--lux-muted))]">{t('Type your full legal name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={user?.name} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2.5 font-display text-xl" />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4" />
            <span>{t('I have read this agreement in full, I agree to it, and I understand that typing my name is my legally binding signature.')}</span>
          </label>
          {signError && <p role="alert" className="text-sm text-[#ff8a8a]">{signError}</p>}
          <button type="button" disabled={busy || !agree || name.trim().length < 3} onClick={sign} className="btn-gold disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <FileSignature size={15} />} {t('Sign agreement')}
          </button>
          <p className="text-xs text-[hsl(var(--lux-faint))]">{t('We record your name, the time, your IP address and device, and a fingerprint of this exact text.')}</p>
        </div>
      )}
    </div>
  );
}
