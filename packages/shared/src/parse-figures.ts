/**
 * Turns founders' free-text figures into chartable data when (and only when)
 * they are clearly structured. Returns null otherwise, so nothing is invented.
 */

/** "Equipment 45%, working capital 30%, hiring 15%" -> shares summing to ~100%. */
export function parseShares(text: string): { label: string; pct: number }[] | null {
  if (!text) return null;
  const items = [...text.matchAll(/([A-Za-z][A-Za-z &/\-']{1,40}?)\s*[:\-–]?\s*(\d{1,3}(?:\.\d+)?)\s*%/g)].map((m) => ({
    label: m[1].trim().replace(/^and\s+/i, '').replace(/^\w/, (c) => c.toUpperCase()),
    pct: Number(m[2]),
  }));
  const total = items.reduce((s, i) => s + i.pct, 0);
  return items.length >= 2 && items.length <= 8 && total >= 95 && total <= 105 ? items : null;
}

function toNumber(raw: string, unit?: string) {
  const n = Number(raw.replace(/,/g, ''));
  const u = (unit ?? '').toLowerCase();
  return n * (u === 'k' ? 1e3 : u === 'm' || u === 'mn' ? 1e6 : u === 'bn' || u === 'b' ? 1e9 : 1);
}

/** "Year 1: $420k · Year 2: $780k · Year 3: $1.3m" -> [{label: 'Year 1', value: 420000}, ...] */
export function parseYearSeries(text: string): { label: string; value: number }[] | null {
  if (!text) return null;
  const items = [...text.matchAll(/(Year\s*\d+|Y\d+|20\d\d)\s*[:\-–]?\s*[£$€]?\s*([\d.,]+)\s*(k|m|mn|bn|b)?\b/gi)].map((m) => ({
    label: /^y\d+$/i.test(m[1]) ? `Year ${m[1].slice(1)}` : m[1].replace(/\s+/g, ' '),
    value: toNumber(m[2], m[3]),
  }));
  return items.length >= 2 && items.length <= 10 && items.every((i) => Number.isFinite(i.value) && i.value >= 0) ? items : null;
}
