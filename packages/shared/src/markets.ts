/**
 * Where a business sells: up to MAX_MARKETS countries, or worldwide. Separate from where the business is based
 * (the raise's country) and where the founder is based (e.g. a UK founder running a business in Rwanda that sells
 * in Rwanda, Kenya and Uganda).
 */
export const WORLDWIDE = 'Worldwide';
export const MAX_MARKETS = 5;

/** Cleans a list of markets: no duplicates, "Worldwide" on its own, at most MAX_MARKETS countries. */
export function normaliseMarkets(list: readonly string[] | null | undefined): string[] {
  const clean = [...new Set((list ?? []).map((m) => m.trim()).filter(Boolean))];
  if (clean.some((m) => m.toLowerCase() === WORLDWIDE.toLowerCase())) return [WORLDWIDE];
  return clean.slice(0, MAX_MARKETS);
}

/** True when the list names more countries than allowed (and is not "Worldwide"). */
export const tooManyMarkets = (list: readonly string[] | null | undefined) =>
  !(list ?? []).some((m) => m.trim().toLowerCase() === WORLDWIDE.toLowerCase()) && new Set((list ?? []).map((m) => m.trim()).filter(Boolean)).size > MAX_MARKETS;
