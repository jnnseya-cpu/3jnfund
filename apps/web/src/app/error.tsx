'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { reportClientError } from '@/components/error-reporter';
import { useT } from '@/lib/i18n';

/** Shown when a page fails to render; the error is reported automatically. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    reportClientError(error, { name: error.digest ? `RenderError ${error.digest}` : 'RenderError' });
  }, [error]);
  return (
    <main className="lux mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="font-display text-3xl">{t('Something went wrong on this page.')}</h1>
      <p className="text-sm text-[hsl(var(--lux-muted))]">{t('We have been told about it automatically. Please try again; if it keeps happening, come back a little later.')}</p>
      <div className="flex gap-3">
        <button type="button" onClick={reset} className="btn-gold">{t('Try again')}</button>
        <Link href="/" className="btn-ghost">{t('Go to the home page')}</Link>
      </div>
    </main>
  );
}
