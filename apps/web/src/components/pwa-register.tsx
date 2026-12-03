'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
// Loaded with every page, so the browser's one-time offer to install the app is caught early.
import '@/components/install-app';

/** Registers the service worker that makes 3JN Fund installable as an app (production only). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return <NewVersionReload />;
}

/**
 * A page left open keeps running the code it was loaded with, even after an update is live. When a newer version
 * is published, the next move to another page loads it fully, so nobody keeps using an old version by accident.
 */
function NewVersionReload() {
  const pathname = usePathname();
  const stale = useRef(false);
  const first = useRef(true);

  useEffect(() => {
    const built = process.env.NEXT_PUBLIC_BUILD_COMMIT;
    if (!built) return;
    const check = () => {
      if (document.visibilityState !== 'visible' || stale.current) return;
      fetch('/api/v1/version', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v: { commit?: string } | null) => {
          if (v?.commit && v.commit !== 'local' && v.commit !== built) stale.current = true;
        })
        .catch(() => undefined);
    };
    check();
    const id = window.setInterval(check, 5 * 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Just arrived on a new page, so nothing typed is lost: load it again with the new version.
    if (stale.current) window.location.reload();
  }, [pathname]);

  return null;
}
