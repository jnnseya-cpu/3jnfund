'use client';

import { shareSource, type ShareSource } from '@3jn/shared/promotion';

/** Remembered for 30 days, so an investor who signs up first and invests later is still credited to the channel. */
const KEEP_MS = 30 * 86400_000;
const key = (slug: string) => `3jn:src:${slug}`;

export function rememberSource(slug: string, raw: string | null): ShareSource {
  const source = shareSource(raw);
  // A tagged link always wins; an untagged visit never overwrites a channel already remembered.
  try {
    if (source !== 'direct' || !recalledSource(slug)) localStorage.setItem(key(slug), JSON.stringify({ source, at: Date.now() }));
  } catch {
    // Storage blocked: the visit is still counted, just not remembered.
  }
  return source;
}

export function recalledSource(slug: string): ShareSource | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as { source: string; at: number } | null;
    return v && Date.now() - v.at < KEEP_MS ? shareSource(v.source) : undefined;
  } catch {
    return undefined;
  }
}
