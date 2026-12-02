/**
 * Checks a language's screen text against the French dictionary (which covers every text on screen):
 * same keys, no empty values, and the same {placeholders}. Usage:
 *   npx tsx scripts/check-translations.ts es [part ...]
 * Parts: core account founder-ai founder-tools admin-ops admin-content public legal (default: all).
 */
import { fr } from '../apps/web/src/i18n/fr';
import { fr_account } from '../apps/web/src/i18n/fr/account';
import { fr_founderAi } from '../apps/web/src/i18n/fr/founder-ai';
import { fr_founderTools } from '../apps/web/src/i18n/fr/founder-tools';
import { fr_adminOps } from '../apps/web/src/i18n/fr/admin-ops';
import { fr_adminContent } from '../apps/web/src/i18n/fr/admin-content';
import { fr_public } from '../apps/web/src/i18n/fr/public';
import { fr_legal } from '../apps/web/src/i18n/fr/legal';

const PARTS = ['core', 'account', 'founder-ai', 'founder-tools', 'admin-ops', 'admin-content', 'public', 'legal'] as const;
type Part = (typeof PARTS)[number];

const frParts: Record<Part, Record<string, string>> = {
  core: Object.fromEntries(Object.entries(fr).filter(([k]) => ![fr_account, fr_founderAi, fr_founderTools, fr_adminOps, fr_adminContent, fr_public, fr_legal].some((d) => k in d))),
  account: fr_account,
  'founder-ai': fr_founderAi,
  'founder-tools': fr_founderTools,
  'admin-ops': fr_adminOps,
  'admin-content': fr_adminContent,
  public: fr_public,
  legal: fr_legal,
};

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const camel = (p: string) => p.replace(/-(.)/g, (_, c: string) => c.toUpperCase());

async function main() {
  const [lang, ...wanted] = process.argv.slice(2);
  if (!lang) throw new Error('Give a language code, e.g. es');
  const parts = (wanted.length ? wanted : PARTS) as Part[];
  let problems = 0;
  for (const part of parts) {
    const mod = await import(`../apps/web/src/i18n/${lang}/${part}`);
    const dict: Record<string, string> = mod[`${lang}_${camel(part)}`] ?? {};
    // The core file must also cover keys that other French parts share with fr.ts's own entries.
    const expected = frParts[part];
    const missing = Object.keys(expected).filter((k) => !(k in dict));
    const empty = Object.entries(dict).filter(([, v]) => !v || !v.trim()).map(([k]) => k);
    const badPh = Object.entries(dict).filter(([k, v]) => placeholders(k) !== placeholders(v)).map(([k]) => k);
    const extra = Object.keys(dict).filter((k) => !(k in expected));
    const n = missing.length + empty.length + badPh.length;
    problems += n;
    console.log(`${lang}/${part}: ${Object.keys(dict).length}/${Object.keys(expected).length} keys` + (n ? ` · ${missing.length} missing · ${empty.length} empty · ${badPh.length} placeholder mismatches` : ' · OK') + (extra.length ? ` · ${extra.length} extra (ignored)` : ''));
    for (const k of missing.slice(0, 15)) console.log(`   missing: ${JSON.stringify(k)}`);
    for (const k of badPh.slice(0, 15)) console.log(`   placeholders differ: ${JSON.stringify(k)} -> ${JSON.stringify(dict[k])}`);
  }
  process.exit(problems ? 1 : 0);
}
main();
