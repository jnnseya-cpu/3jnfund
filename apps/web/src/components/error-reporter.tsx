'use client';

import { useEffect } from 'react';

const sent = new Set<string>();
const MAX_PER_PAGE_LOAD = 5;

/** Ignored: browser extensions, cross-origin script noise and harmless layout warnings. */
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i, /chrome-extension:|moz-extension:|safari-extension:/i, /Non-Error promise rejection captured/i];

/** Sends an error from this browser to the error watch (personal data is removed on the server). */
export function reportClientError(error: unknown, extra?: { name?: string }) {
  try {
    const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : JSON.stringify(error)?.slice(0, 500) ?? 'Unknown error');
    const message = e.message || String(error);
    if (NOISE.some((re) => re.test(message) || (e.stack && re.test(e.stack)))) return;
    const key = `${e.name}|${message}`;
    if (sent.has(key) || sent.size >= MAX_PER_PAGE_LOAD) return;
    sent.add(key);
    void fetch('/api/v1/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: extra?.name ?? e.name, message: message.slice(0, 2000), stack: e.stack?.slice(0, 8000), page: window.location.pathname }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Never let reporting break the page.
  }
}

/** Listens for uncaught errors and rejected promises anywhere in the site. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      // Errors in third-party scripts have no useful details.
      if (ev.filename && !ev.filename.startsWith(window.location.origin)) return;
      reportClientError(ev.error ?? ev.message);
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      // Failed API calls already show a message to the person and are recorded by the server when they are bugs.
      const r = ev.reason as { status?: number } | undefined;
      if (r && typeof r === 'object' && typeof r.status === 'number') return;
      reportClientError(ev.reason, { name: 'UnhandledRejection' });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
