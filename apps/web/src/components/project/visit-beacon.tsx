'use client';

import { useEffect } from 'react';
import { rememberSource } from '@/lib/share-source';

/** Counts this visit for the founder's channel figures (once per page load) and remembers which link it came from. */
export function VisitBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    const source = rememberSource(slug, new URLSearchParams(window.location.search).get('utm_source'));
    fetch(`/api/v1/projects/${encodeURIComponent(slug)}/visit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source }),
      keepalive: true,
    }).catch(() => {});
  }, [slug]);
  return null;
}
