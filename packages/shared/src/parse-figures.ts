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

/* -------------------------------------------------------------------------- */
/* What a founder says they are raising                                        */
/* -------------------------------------------------------------------------- */

export type StatedTerms = { amount?: number; fundingType?: 'Equity' | 'Royalty'; equityPct?: number; revenueSharePct?: number };

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, mille: 1e3, m: 1e6, mn: 1e6, mio: 1e6, million: 1e6, millions: 1e6, millón: 1e6, millones: 1e6, milhão: 1e6, milhões: 1e6, bn: 1e9, billion: 1e9, milliard: 1e9, milliards: 1e9 };
/** "2", "2.5", "2,000,000", "2 000 000", "1.500.000" or "2,5" (decimal comma) as a number. */
function readNumber(raw: string) {
  const s = raw.replace(/[\s  ]/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  return Number(s.replace(',', '.'));
}
const NUM = String.raw`(\d{1,3}(?:[,.\s  ]\d{3})+|\d+(?:[.,]\d+)?)`;
const UNIT = String.raw`(k|thousand|mille|mn|mio|millions?|mill[oó]n(?:es)?|milh(?:ão|ões)|m|bn|billion|milliards?)?`;
const CUR = String.raw`(?:US\s?\$|USD|\$|dollars?|d[oó]lares|dólares)`;
const ASK = /\b(seek|seeks|seeking|raise|raises|raising|need|needs|looking for|asks? for|lev[eé]e|l[eè]ve|cherche|recherche|besoin|busca|buscamos|procura|recaudar|captar|tafuta|inahitaji)\b/i;

/**
 * The amount, deal type and stake a founder states in their own words, e.g. "The company seeks US$2 million for a 15%
 * equity stake" -> { amount: 2000000, fundingType: 'Equity', equityPct: 15 }. Only what is clearly stated is returned:
 * the amount must be in dollars, and when several amounts appear, the one in a sentence about raising money is used.
 */
export function parseStatedTerms(text: string): StatedTerms {
  const out: StatedTerms = {};
  if (!text) return out;
  const amounts: { value: number; ask: boolean }[] = [];
  const sentences = text.split(/(?<=[.!?;])\s+/);
  const re = new RegExp(String.raw`${CUR}\s?${NUM}\s?${UNIT}\b|${NUM}\s?${UNIT}\s?(?:de\s|d['’]|of\s)?${CUR}`, 'gi');
  for (const sentence of sentences) {
    for (const m of sentence.matchAll(re)) {
      const [num, unit] = m[1] !== undefined ? [m[1], m[2]] : [m[3], m[4]];
      const value = readNumber(num) * (SCALE[(unit ?? '').toLowerCase()] ?? 1);
      if (Number.isFinite(value) && value >= 100) amounts.push({ value: Math.round(value), ask: ASK.test(sentence) });
    }
  }
  const asked = amounts.filter((a) => a.ask);
  if (asked.length) out.amount = asked[0].value;
  else if (amounts.length === 1) out.amount = amounts[0].value;

  const pct = String.raw`(\d{1,2}(?:[.,]\d+)?)\s?%`;
  const equity =
    new RegExp(String.raw`${pct}\s?(?:equity|stake|of (?:the )?(?:company|business|shares)|shares?|ownership|du capital|des parts|de participation|de (?:la )?(?:empresa|compa[nñ]ía|sociedade)|das (?:a[cç][oõ]es|quotas)|hisa)`, 'i').exec(text) ??
    new RegExp(String.raw`(?:equity|stake|participation|participaci[oó]n|participa[cç][aã]o|share)\s(?:of\s|de\s)?${pct}`, 'i').exec(text);
  const royalty =
    new RegExp(String.raw`${pct}\s?(?:of (?:its |the |our )?(?:revenue|sales|turnover)|revenue[- ]share|royalt(?:y|ies)|du chiffre d.affaires|des revenus|de (?:los |las )?(?:ingresos|ventas)|da receita|das vendas|ya mapato)`, 'i').exec(text);
  if (equity && !royalty) {
    out.fundingType = 'Equity';
    out.equityPct = Number(equity[1].replace(',', '.'));
  } else if (royalty && !equity) {
    out.fundingType = 'Royalty';
    out.revenueSharePct = Number(royalty[1].replace(',', '.'));
  } else if (!equity && !royalty) {
    if (/\b(equity|actions|parts sociales|acciones|a[cç][oõ]es|hisa)\b/i.test(text)) out.fundingType = 'Equity';
    else if (/\b(royalt(?:y|ies)|revenue[- ]share|revenue[- ]based)\b/i.test(text)) out.fundingType = 'Royalty';
  }
  return out;
}
