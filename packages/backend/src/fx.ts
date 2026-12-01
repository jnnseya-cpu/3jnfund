import 'server-only';
import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { BASE_CURRENCY, CURRENCY_CODES, type FxRates } from '@3jn/shared/currency';
import { getDb, schema } from './db';
import { background } from './context';

/**
 * Exchange rates, used only to show approximate local equivalents of USD
 * amounts. Money itself never changes currency here: every amount stays USD,
 * and card charges in another currency are converted by the payment provider.
 *
 * Rates come from FX_RATES_URL (any JSON with a `rates` object of units per
 * 1 USD, e.g. https://open.er-api.com/v6/latest/USD), from FX_RATES_FILE (a
 * local JSON file of the same shape, used for tests and offline set-ups), or
 * from staff entering them. Unknown rates are never guessed: the equivalent
 * is simply not shown.
 */
const DEFAULT_URL = 'https://open.er-api.com/v6/latest/USD';
const MAX_AGE_MS = Number(process.env.FX_MAX_AGE_HOURS ?? 12) * 3600_000;

let cache: { at: number; value: FxRates } | null = null;
let refreshing: Promise<number> | null = null;

/** Keeps only supported currencies with a positive, finite rate. */
function clean(rates: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!rates || typeof rates !== 'object') return out;
  for (const [k, v] of Object.entries(rates as Record<string, unknown>)) {
    const code = k.toUpperCase();
    const n = typeof v === 'string' ? Number(v) : v;
    if (code !== BASE_CURRENCY && CURRENCY_CODES.includes(code) && typeof n === 'number' && Number.isFinite(n) && n > 0) out[code] = n;
  }
  return out;
}

export async function saveRates(rates: Record<string, number>, source: string) {
  const rows = Object.entries(clean(rates)).map(([currency, perUsd]) => ({ currency, perUsd: perUsd.toString(), source: source.slice(0, 200), fetchedAt: new Date() }));
  if (!rows.length) return 0;
  await getDb()
    .insert(schema.fxRates)
    .values(rows)
    .onConflictDoUpdate({
      target: schema.fxRates.currency,
      set: { perUsd: sql`excluded.per_usd`, source: sql`excluded.source`, fetchedAt: sql`excluded.fetched_at` },
    });
  cache = null;
  return rows.length;
}

async function fetchRates(): Promise<{ rates: Record<string, number>; source: string }> {
  const file = process.env.FX_RATES_FILE;
  if (file) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { rates: clean(data.rates), source: `file:${file.split('/').pop()}` };
  }
  const url = process.env.FX_RATES_URL || DEFAULT_URL;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`FX source returned ${res.status}`);
  const data = (await res.json()) as { base?: string; base_code?: string; rates?: unknown };
  const base = (data.base_code ?? data.base ?? BASE_CURRENCY).toUpperCase();
  if (base !== BASE_CURRENCY) throw new Error(`FX source is based on ${base}, expected ${BASE_CURRENCY}`);
  return { rates: clean(data.rates), source: new URL(url).host };
}

/** Fetches fresh rates and stores them. Returns how many were saved; failures keep the old rates. */
export function refreshRates(): Promise<number> {
  refreshing ??= (async () => {
    try {
      const { rates, source } = await fetchRates();
      return await saveRates(rates, source);
    } catch (e) {
      console.warn('[fx] could not refresh exchange rates:', (e as Error).message);
      return 0;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function readRates(): Promise<FxRates> {
  const rows = await getDb().select().from(schema.fxRates);
  const rates: Record<string, number> = {};
  let newest: Date | null = null;
  let source: string | null = null;
  for (const r of rows) {
    rates[r.currency] = Number(r.perUsd);
    if (!newest || r.fetchedAt > newest) {
      newest = r.fetchedAt;
      source = r.source;
    }
  }
  return { base: 'USD', rates, updatedAt: newest?.toISOString() ?? null, source };
}

/** Current rates. Refreshes in the background when they are old, and waits once when there are none. */
export async function getRates(): Promise<FxRates> {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;
  let value = await readRates();
  const age = value.updatedAt ? Date.now() - new Date(value.updatedAt).getTime() : Infinity;
  if (!Object.keys(value.rates).length) {
    if (await refreshRates()) value = await readRates();
  } else if (age > MAX_AGE_MS) {
    background(() => refreshRates(), 'fx');
  }
  cache = { at: Date.now(), value };
  return value;
}

/** For the scheduled job: refresh when older than the maximum age. */
export async function refreshRatesIfStale() {
  const value = await readRates();
  const age = value.updatedAt ? Date.now() - new Date(value.updatedAt).getTime() : Infinity;
  return age > MAX_AGE_MS ? refreshRates() : 0;
}
