'use client';

import { BankLinkCard } from '@/components/bank-link';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BadgeCheck, Camera, CheckCircle2, Clock, FileText, Loader2, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { AuthWrapper, useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/api-client';
import { uploadFile } from '@/lib/storage-service';
import { countries } from '@/lib/countries';
import { LuxNav } from '@/components/landing/nav';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

type KycStatus = { status: 'NOT_STARTED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'; adminNotes?: string | null; createdAt?: string };
type Slot = 'documentFront' | 'documentBack' | 'selfie' | 'proofOfAddress';
type Uploaded = { id: string; name: string; preview?: string };

const DOCS = [
  { value: 'passport', label: 'Passport', needsBack: false },
  { value: 'national_id', label: 'National ID card', needsBack: true },
  { value: 'driving_licence', label: 'Driving licence', needsBack: true },
] as const;

function UploadBox({ label, hint, icon: Icon, value, onFile, busy, accept = 'image/jpeg,image/png,image/webp,application/pdf', capture }: {
  label: string; hint: string; icon: typeof Upload; value?: Uploaded; onFile: (f: File) => void; busy: boolean; accept?: string; capture?: 'user' | 'environment';
}) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <button
      type="button"
      onClick={() => ref.current?.click()}
      className={cn('relative flex min-h-[150px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 text-center transition-colors', value ? 'border-[#0aac23]/60 bg-[#0aac23]/[0.06]' : 'border-white/15 hover:border-white/35')}
    >
      <input ref={ref} type="file" accept={accept} capture={capture} className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {value?.preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value.preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
      ) : null}
      <span className="relative flex flex-col items-center">
        {busy ? <Loader2 className="animate-spin" /> : value ? <CheckCircle2 className="text-[#0aac23]" /> : <Icon className="text-[hsl(var(--lux-muted))]" />}
        <span className="mt-2 font-bold">{label}</span>
        <span className="mt-1 text-xs text-[hsl(var(--lux-muted))]">{value ? t('{name} · tap to replace', { name: value.name }) : hint}</span>
      </span>
    </button>
  );
}

function KycFlow() {
  const t = useT();
  const { user, refreshUser } = useAuth();
  const [status, setStatus] = useState<KycStatus | null>(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', dateOfBirth: '', country: user?.country ?? '', addressLine1: '', addressLine2: '', city: '', postalCode: '', documentType: 'passport' as (typeof DOCS)[number]['value'] });
  const [files, setFiles] = useState<Partial<Record<Slot, Uploaded>>>({});
  const [uploading, setUploading] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    apiRequest<KycStatus>('/kyc/status').then(setStatus).catch(() => setStatus({ status: 'NOT_STARTED' }));
    if (user?.name) {
      const [first, ...rest] = user.name.split(' ');
      setForm((f) => ({ ...f, firstName: f.firstName || first, lastName: f.lastName || rest.join(' ') }));
    }
  }, [user?.name]);

  // While the AI compliance agent reviews, check back every few seconds.
  useEffect(() => {
    if (status?.status !== 'SUBMITTED') return;
    const timer = setInterval(async () => {
      const s = await apiRequest<KycStatus>('/kyc/status').catch(() => null);
      if (s && s.status !== 'SUBMITTED') {
        setStatus(s);
        refreshUser();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [status?.status, refreshUser]);

  const doc = DOCS.find((d) => d.value === form.documentType)!;
  const ready = form.firstName && form.lastName && form.dateOfBirth && form.country && form.addressLine1.trim().length >= 3 && form.city.trim().length >= 2 && files.documentFront && files.selfie && (!doc.needsBack || files.documentBack);

  async function onFile(slot: Slot, file: File) {
    setError(null);
    if (file.size > 10 * 1024 * 1024) return setError(t('Files must be 10 MB or smaller.'));
    setUploading(slot);
    const res = await uploadFile(file, 'kyc');
    setUploading(null);
    if (!res.success || !res.id) return setError(res.error ? t(res.error) : t('Upload failed. Please try again.'));
    setFiles((f) => ({ ...f, [slot]: { id: res.id!, name: file.name, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined } }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest('/kyc/submit', {
        method: 'POST',
        body: {
          ...form,
          documentFrontFileId: files.documentFront!.id,
          documentBackFileId: doc.needsBack ? files.documentBack?.id : undefined,
          selfieFileId: files.selfie!.id,
          proofOfAddressFileId: files.proofOfAddress?.id,
        },
      });
      setStatus({ status: 'SUBMITTED' });
      setRetry(false);
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Submission failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (!status) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  if (status.status === 'APPROVED') {
    return (
      <div className="panel mx-auto max-w-xl p-10 text-center">
        <BadgeCheck size={56} className="mx-auto text-[#0aac23]" />
        <h1 className="font-display mt-5 text-4xl">{t("You're verified.")}</h1>
        <p className="mt-3 text-[hsl(var(--lux-muted))]">{user?.role === 'PROJECT_OWNER' ? t('You can now invest in opportunities and launch your raise.') : t('You can now invest in opportunities.')}</p>
        <Link href={user?.role === 'PROJECT_OWNER' ? '/dashboard/create-project' : '/projects'} className="btn-gold mt-8">{user?.role === 'PROJECT_OWNER' ? t('Start your raise') : t('Browse opportunities')} <ArrowRight size={16} /></Link>
        <BankLinkCard className="mt-8 text-left" />
      </div>
    );
  }

  if (status.status === 'SUBMITTED') {
    return (
      <div className="panel mx-auto max-w-xl p-10 text-center">
        <Clock size={52} className="mx-auto text-[#d9c99f]" />
        <h1 className="font-display mt-5 text-4xl">{t("We're checking your documents.")}</h1>
        <p className="mt-3 text-[hsl(var(--lux-muted))]">{t('Our compliance team, helped by AI, is reviewing your application. Most checks finish within minutes; some take up to one working day. This page updates by itself.')}</p>
        <Loader2 className="mx-auto mt-6 animate-spin text-[hsl(var(--lux-muted))]" />
        <BankLinkCard className="mt-8 text-left" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      {status.status === 'REJECTED' && !retry ? (
        <div className="panel mb-6 border-[#eb6263]/40 p-6">
          <p className="flex items-center gap-2 font-bold text-[#ff8a8a]"><XCircle size={18} /> {t('Your verification needs another look')}</p>
          {status.adminNotes && <p className="mt-2 text-sm text-[hsl(var(--lux-text)/0.85)]">{status.adminNotes}</p>}
          <button onClick={() => setRetry(true)} className="btn-gold mt-4 !h-10">{t('Try again')}</button>
        </div>
      ) : null}

      {(status.status !== 'REJECTED' || retry) && (
        <form onSubmit={submit} className="space-y-6">
          <div>
            <p className="eyebrow"><ShieldCheck size={13} /> {t('Identity verification')}</p>
            <h1 className="font-display mt-3 text-4xl sm:text-5xl">{t('Verify your identity.')}</h1>
            <p className="mt-3 text-[hsl(var(--lux-muted))]">{t('Required by law before you invest or raise. It takes about two minutes. Your documents are encrypted in transit and only our compliance team can see them.')}</p>
          </div>

          <BankLinkCard />

          <section className="panel space-y-4 p-6">
            <h2 className="text-lg font-bold">{t('1. Your details')}</h2>
            <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Exactly as they appear on your ID.')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm">{t('First name')}<input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="field mt-1 w-full" autoComplete="given-name" /></label>
              <label className="text-sm">{t('Last name')}<input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="field mt-1 w-full" autoComplete="family-name" /></label>
              <label className="text-sm">{t('Date of birth')}<input required type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="field mt-1 w-full" autoComplete="bday" /></label>
              <label className="text-sm">{t('Country of residence')}
                <select required value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="field mt-1 w-full">
                  <option value="">{t('Select')}</option>
                  {countries.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <fieldset className="space-y-3">
              <legend className="text-sm">{t('Home address')}</legend>
              <label className="block text-sm">{t('Street and house number')}<input required value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} className="field mt-1 w-full" autoComplete="address-line1" placeholder={t('e.g. 30 Avenue du Commerce')} /></label>
              <label className="block text-sm">{t('District, apartment or building (optional)')}<input value={form.addressLine2} onChange={(e) => setForm({ ...form, addressLine2: e.target.value })} className="field mt-1 w-full" autoComplete="address-line2" placeholder={t('e.g. Gombe, Apartment 4B')} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">{t('Town or city')}<input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="field mt-1 w-full" autoComplete="address-level2" placeholder={t('e.g. Kinshasa')} /></label>
                <label className="block text-sm">{t('Postcode (if you have one)')}<input value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className="field mt-1 w-full" autoComplete="postal-code" /></label>
              </div>
            </fieldset>
          </section>

          <section className="panel space-y-4 p-6">
            <h2 className="text-lg font-bold">{t('2. Photo ID')}</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('Document type')}>
              {DOCS.map((d) => (
                <button key={d.value} type="button" className="chip" aria-pressed={form.documentType === d.value} onClick={() => setForm({ ...form, documentType: d.value })}>{t(d.label)}</button>
              ))}
            </div>
            <div className={cn('grid gap-4', doc.needsBack && 'sm:grid-cols-2')}>
              <UploadBox label={doc.needsBack ? t('Front of document') : t('Photo page')} hint={t('Clear photo, all four corners visible')} icon={FileText} value={files.documentFront} busy={uploading === 'documentFront'} onFile={(f) => onFile('documentFront', f)} capture="environment" />
              {doc.needsBack && <UploadBox label={t('Back of document')} hint={t('Clear photo of the reverse')} icon={FileText} value={files.documentBack} busy={uploading === 'documentBack'} onFile={(f) => onFile('documentBack', f)} capture="environment" />}
            </div>
          </section>

          <section className="panel space-y-4 p-6">
            <h2 className="text-lg font-bold">{t('3. Selfie and proof of address')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <UploadBox label={t('Selfie')} hint={t('Face the camera, good light, no hat or glasses')} icon={Camera} value={files.selfie} busy={uploading === 'selfie'} onFile={(f) => onFile('selfie', f)} accept="image/jpeg,image/png,image/webp" capture="user" />
              <UploadBox label={t('Proof of address (optional)')} hint={t('Utility bill or bank statement from the last 3 months')} icon={Upload} value={files.proofOfAddress} busy={uploading === 'proofOfAddress'} onFile={(f) => onFile('proofOfAddress', f)} />
            </div>
          </section>

          {error && <p role="alert" className="rounded-xl border border-[#eb6263]/40 bg-[#eb6263]/10 p-3 text-sm text-[#ff8a8a]">{error}</p>}
          <button type="submit" disabled={!ready || busy || !!uploading} className="btn-gold w-full justify-center disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <>{t('Submit for verification')} <ArrowRight size={16} /></>}
          </button>
          <p className="text-center text-xs text-[hsl(var(--lux-faint))]">{t('By submitting you confirm the documents are genuine and belong to you. See our')} <Link href="/privacy" className="underline">{t('privacy policy')}</Link>.</p>
        </form>
      )}
    </div>
  );
}

export default function KycPage() {
  return (
    <div className="lux min-h-screen">
      <LuxNav />
      <main className="glow relative px-6 pb-24 pt-32">
        <div className="relative z-10">
          <AuthWrapper>
            <KycFlow />
          </AuthWrapper>
        </div>
      </main>
    </div>
  );
}
