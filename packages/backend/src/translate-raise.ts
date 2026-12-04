import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { runAi } from './ai/gateway';
import { background } from './context';
import { LANGS, isLang, type Lang } from '@3jn/shared/i18n';

/**
 * Automatic translation of a raise, so investors read it in their own language: people invest only in what they
 * understand. Everything written about the raise is translated (the founder's texts, the chart labels and
 * workflow, the AI risk assessment), once per language, and kept until the texts change. The founder's
 * original stays the official version; the page says so and can show it.
 */

/** The founder's texts that are translated (figures, terms and names are not). */
const PROJECT_FIELDS = [
  'title', 'shortSummary', 'campaignHeadline', 'campaignShortPitch', 'fullDescription', 'useOfFunds', 'revenueForecast', 'expenseForecast',
  'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'investorReturnSimulation', 'campaignFullPitch', 'investorFaq', 'campaignRiskNote',
  'founderProfile',
] as const;
/** In charts, the risk assessment and the readiness score: the keys whose text is read by investors. */
const TEXT_KEYS = new Set(['label', 'step', 'detail', 'what', 'item', 'basis', 'note', 'summary', 'title', 'mitigation', 'verdict']);
const TEXT_LISTS = new Set(['strengths', 'questionsForFounder']);

type Entry = [path: string, text: string];
type Loose = Record<string, unknown>;

const translatable = (s: string) => s.trim().length > 1 && /\p{L}/u.test(s) && !/^https?:\/\/\S+$/.test(s.trim());

function walk(node: unknown, path: string, out: Entry[], key = '') {
  if (typeof node === 'string') {
    if ((TEXT_KEYS.has(key) || TEXT_LISTS.has(key)) && translatable(node)) out.push([path, node]);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => walk(v, `${path}.${i}`, out, TEXT_LISTS.has(key) ? key : ''));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Loose)) {
      // Research sources are titles of real pages: kept as published.
      if (k === 'sources' || k === 'founderFit' || k === 'supporting') continue;
      walk(v, `${path}.${k}`, out, k);
    }
  }
}

/** Every text a reader sees, by path: "p.title", "v.businessFlow.0.step", "r.keyRisks.2.detail". */
export function collectTexts(project: Loose, risk: Loose | null | undefined): Entry[] {
  const out: Entry[] = [];
  for (const f of PROJECT_FIELDS) {
    const v = project[f];
    if (typeof v === 'string' && translatable(v)) out.push([`p.${f}`, v]);
  }
  if (project.visuals) walk(project.visuals, 'v', out);
  if (project.readiness && typeof project.readiness === 'object') walk((project.readiness as Loose).components, 'q', out);
  if (risk) walk(risk, 'r', out);
  return out;
}

const hashOf = (entries: Entry[]) => createHash('sha256').update(JSON.stringify(entries)).digest('hex');

function setPath(root: Loose, parts: string[], value: string) {
  let o: unknown = root;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!o || typeof o !== 'object') return;
    o = (o as Loose)[parts[i]];
  }
  if (o && typeof o === 'object' && typeof (o as Loose)[parts[parts.length - 1]] === 'string') (o as Loose)[parts[parts.length - 1]] = value;
}

/** The project and risk with the translated texts in place (copies; the originals are untouched). */
export function applyTexts<P extends Loose, R extends Loose | null | undefined>(project: P, risk: R, items: Record<string, string>) {
  const p = structuredClone(project) as P;
  const r = (risk ? structuredClone(risk) : risk) as R;
  for (const [path, text] of Object.entries(items)) {
    const [root, ...rest] = path.split('.');
    if (root === 'p') setPath(p, rest, text);
    else if (root === 'v' && p.visuals) setPath(p.visuals as Loose, rest, text);
    else if (root === 'q' && p.readiness) setPath((p.readiness as Loose).components as Loose, rest, text);
    else if (root === 'r' && r) setPath(r as Loose, rest, text);
  }
  return { project: p, risk: r };
}

const langName = (l: string) => ({ en: 'English', fr: 'French', es: 'Spanish', pt: 'Portuguese (Portugal)', sw: 'Swahili', ar: 'Arabic' })[l] ?? l;

const SYSTEM = `You translate an investment raise on a crowdfunding platform so ordinary investors can understand it in their own language.
Rules:
- Translate faithfully and completely: never summarise, shorten, soften, add or leave anything out. Risks and warnings keep their full force.
- Keep exactly as written: every number, amount, percentage, currency code and date; names of people, companies, brands, places, laws and websites; URLs; e-mail addresses.
- Keep the layout: line breaks, bullets (•, -), numbering and headings.
- Keep these markers in English, character for character, because the page reads them: "Year 1:", "Year 2:" (any "Year N:"), "Q:" and "A:" at the start of a line, and anything inside [Founder to confirm: ...].
- Use plain, natural, professional language a non-specialist understands; use the usual local term for financial words.
- If a text is already in the target language, return it unchanged.
Return every id you were given, once.`;

const Batch = z.object({ items: z.array(z.object({ id: z.string(), text: z.string() })) });
const Detected = z.object({ language: z.enum(LANGS.map((l) => l.code) as [Lang, ...Lang[]]).nullable().describe('The language the texts are written in, if it is one of these; null otherwise.') });

/** A short fingerprint of one original text: its translation is current while this matches. */
const digestOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** What readers see first goes first, so the top of the page is translated within moments. */
const FIRST = new Set(['p.title', 'p.shortSummary', 'p.campaignHeadline', 'p.campaignShortPitch']);

/** Groups texts into requests of a manageable size (a long text goes alone). */
function batches(entries: Entry[], maxChars = 4500) {
  const ordered = [...entries.filter(([p]) => FIRST.has(p)), ...entries.filter(([p]) => !FIRST.has(p))];
  const out: Entry[][] = [];
  let cur: Entry[] = [];
  let size = 0;
  for (const e of ordered) {
    if (cur.length && (size + e[1].length > maxChars || (FIRST.has(cur[0][0]) && !FIRST.has(e[0])))) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(e);
    size += e[1].length;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function inParallel(jobs: (() => Promise<void>)[], limit = 5) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, jobs.length) }, async () => {
      while (next < jobs.length) await jobs[next++]();
    })
  );
}

async function detectLanguage(projectId: string, entries: Entry[]) {
  const sample = entries
    .filter(([p]) => p.startsWith('p.'))
    .map(([, t]) => t)
    .join('\n')
    .slice(0, 1500);
  const r = await runAi({ task: 'raise-language', system: 'You identify the language a text is written in.', user: sample, output: Detected, effort: 'low', projectId });
  return r.output.language;
}

type Row = typeof schema.projectTranslations.$inferSelect;

/** The texts whose translation is current, and the ones still to translate. */
function coverage(row: Pick<Row, 'items' | 'sourceDigests'> | undefined, entries: Entry[]) {
  const items: Record<string, string> = {};
  const missing: Entry[] = [];
  for (const [path, text] of entries) {
    if (row?.sourceDigests?.[path] !== digestOf(text)) missing.push([path, text]);
    else if (row.items[path]) items[path] = row.items[path];
  }
  return { items, missing, done: entries.length - missing.length, total: entries.length };
}

/** Saves one batch the moment it is translated (so nothing is lost if the server stops midway). */
async function saveBatch(rowId: string, items: Record<string, string>, digests: Record<string, string>) {
  const t = schema.projectTranslations;
  await getDb()
    .update(t)
    .set({ items: sql`${t.items} || ${JSON.stringify(items)}::jsonb`, sourceDigests: sql`${t.sourceDigests} || ${JSON.stringify(digests)}::jsonb`, updatedAt: new Date() })
    .where(eq(t.id, rowId));
}

async function translateBatch(projectId: string, lang: Lang, group: Entry[]) {
  const r = await runAi({
    task: 'raise-translate',
    system: SYSTEM,
    user: `Translate each text into ${langName(lang)}.\n\n${JSON.stringify(group.map(([id, text]) => ({ id, text })), null, 1)}`,
    output: Batch,
    effort: 'low',
    maxTokens: 16000,
    projectId,
  });
  const wanted = new Map(group);
  const items: Record<string, string> = {};
  for (const { id, text } of r.output.items) if (wanted.has(id) && text.trim()) items[id] = text;
  return items;
}

/**
 * Translates the texts still missing, a few requests at a time, saving each as it comes back. A request that fails
 * is tried once more; a text the AI leaves out is asked for again on its own, then kept in the original.
 */
async function translateMissing(projectId: string, lang: Lang, rowId: string, missing: Entry[]) {
  let failures = 0;
  let lastError = '';
  const run = async (group: Entry[], retry: boolean): Promise<void> => {
    let items: Record<string, string>;
    try {
      items = await translateBatch(projectId, lang, group);
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'failed';
      if (retry) return run(group, false);
      failures++;
      return;
    }
    const left = group.filter(([p]) => !items[p]);
    const finished = retry && left.length ? group.filter(([p]) => items[p]) : group;
    if (finished.length) await saveBatch(rowId, items, Object.fromEntries(finished.map(([p, text]) => [p, digestOf(text)])));
    if (retry && left.length) await run(left, false);
  };
  await inParallel(batches(missing).map((g) => () => run(g, true)));
  if (failures) throw new Error(lastError || 'Some texts could not be translated.');
}

const STALE_MS = 3 * 60_000;
const RETRY_FAILED_MS = 5 * 60_000;

async function upsert(projectId: string, lang: string, patch: Partial<typeof schema.projectTranslations.$inferInsert> & { sourceHash: string }) {
  const values = { projectId, lang, ...patch, updatedAt: new Date() };
  await getDb()
    .insert(schema.projectTranslations)
    .values(values)
    .onConflictDoUpdate({ target: [schema.projectTranslations.projectId, schema.projectTranslations.lang], set: values });
}

/** Claims the job (one per raise and language at a time); what was translated before is kept. */
async function claim(projectId: string, lang: Lang, hash: string, row: Row | undefined): Promise<string | null> {
  if (!row) {
    const inserted = await getDb()
      .insert(schema.projectTranslations)
      .values({ projectId, lang, sourceHash: hash, status: 'RUNNING' })
      .onConflictDoNothing()
      .returning({ id: schema.projectTranslations.id });
    return inserted[0]?.id ?? null;
  }
  const claimed = await getDb()
    .update(schema.projectTranslations)
    .set({ sourceHash: hash, status: 'RUNNING', error: null, updatedAt: new Date() })
    .where(and(eq(schema.projectTranslations.id, row.id), eq(schema.projectTranslations.updatedAt, row.updatedAt)))
    .returning({ id: schema.projectTranslations.id });
  return claimed[0]?.id ?? null;
}

async function runJob(projectId: string, lang: Lang, rowId: string, entries: Entry[], hash: string, knownSource: string | null) {
  const t = schema.projectTranslations;
  try {
    let source = knownSource;
    if (!source) {
      source = (await detectLanguage(projectId, entries)) ?? 'other';
      await upsert(projectId, 'src', { sourceHash: hash, status: 'READY', sourceLang: source });
    }
    if (source === lang) {
      await getDb().update(t).set({ status: 'SAME', sourceLang: source, updatedAt: new Date() }).where(eq(t.id, rowId));
      return;
    }
    await getDb().update(t).set({ sourceLang: source }).where(eq(t.id, rowId));
    const row = (await getDb().select().from(t).where(eq(t.id, rowId)))[0];
    await translateMissing(projectId, lang, rowId, coverage(row, entries).missing);
    await getDb().update(t).set({ status: 'READY', error: null, updatedAt: new Date() }).where(eq(t.id, rowId));
  } catch (e) {
    console.error('[translate] could not translate the raise', projectId, lang, e instanceof Error ? e.message : e);
    // What was translated stays; the rest is tried again a little later.
    await getDb()
      .update(t)
      .set({ status: 'FAILED', error: e instanceof Error ? e.message.slice(0, 500) : 'failed', updatedAt: new Date() })
      .where(eq(t.id, rowId))
      .catch(() => undefined);
  }
}

export type TranslationState = {
  lang: Lang;
  status: 'READY' | 'PENDING' | 'SAME' | 'FAILED';
  from: string | null;
  /** How many of the raise's texts are translated so far. */
  progress?: { done: number; total: number };
};

/**
 * The raise in the reader's language: every text translated so far is shown straight away; the rest is translated
 * in the background (the page checks back and fills it in as it comes).
 */
export async function translated<P extends Loose, R extends Loose | null | undefined>(
  projectId: string,
  lang: string | null | undefined,
  project: P,
  risk: R,
  opts: { start?: boolean } = {}
): Promise<{ project: P; risk: R; translation: TranslationState | null }> {
  if (!isLang(lang)) return { project, risk, translation: null };
  const entries = collectTexts(project, risk);
  if (!entries.length) return { project, risk, translation: null };
  const hash = hashOf(entries);
  const rows = await getDb()
    .select()
    .from(schema.projectTranslations)
    .where(and(eq(schema.projectTranslations.projectId, projectId), inArray(schema.projectTranslations.lang, [lang, 'src'])))
    .catch(() => [] as Row[]);
  const src = rows.find((r) => r.lang === 'src');
  const row = rows.find((r) => r.lang === lang);
  const source = src?.sourceLang ?? null;
  if (source === lang || row?.status === 'SAME') return { project, risk, translation: { lang, status: 'SAME', from: source } };

  const cover = coverage(row, entries);
  const applied = applyTexts(project, risk, cover.items);
  const from = row?.sourceLang ?? source;
  if (!cover.missing.length) return { ...applied, translation: { lang, status: 'READY', from } };

  const age = row ? Date.now() - row.updatedAt.getTime() : Infinity;
  const busy = row?.status === 'RUNNING' && age < STALE_MS;
  const resting = row?.status === 'FAILED' && age < RETRY_FAILED_MS;
  if (!busy && !resting && opts.start !== false) {
    const rowId = await claim(projectId, lang, hash, row);
    if (rowId) background(() => runJob(projectId, lang, rowId, entries, hash, src?.sourceHash === hash ? source : null), 'translate');
  }
  const progress = { done: cover.done, total: cover.total };
  return { ...applied, translation: { lang, status: resting ? 'FAILED' : 'PENDING', from, progress } };
}

const CARD_FIELDS = ['title', 'shortSummary', 'campaignHeadline'] as const;

/** Raise cards in a list: translated title and summary where they are ready; missing ones are started. */
export async function translateCards<P extends Loose & { id: string }>(projects: P[], lang: string | null | undefined, startLimit = 3) {
  if (!isLang(lang) || !projects.length) return projects;
  const rows = await getDb()
    .select()
    .from(schema.projectTranslations)
    .where(and(inArray(schema.projectTranslations.projectId, projects.map((p) => p.id)), inArray(schema.projectTranslations.lang, [lang, 'src'])))
    .catch(() => [] as Row[]);
  let started = 0;
  return Promise.all(
    projects.map(async (p) => {
      const src = rows.find((r) => r.projectId === p.id && r.lang === 'src');
      if (src?.sourceLang === lang) return p;
      const row = rows.find((r) => r.projectId === p.id && r.lang === lang);
      if (row) {
        const cardEntries = CARD_FIELDS.flatMap((f) => (typeof p[f] === 'string' ? [[`p.${f}`, p[f] as string] as Entry] : []));
        return applyTexts(p, null, coverage(row, cardEntries).items).project;
      }
      // Cards carry only part of the raise; the full translation is made from the raise itself.
      if (started < startLimit && p.status === 'LIVE') {
        started++;
        const id = p.id;
        background(async () => {
          const { loadForTranslation } = await import('./translate-load');
          const full = await loadForTranslation(id);
          if (full) await translated(id, lang, full.project, full.risk);
        }, 'translate');
      }
      return p;
    })
  );
}

/** Every language the site speaks, translated now (each one skipped when already up to date). */
export async function translateAllLanguages(projectId: string, opts: { budgetMs?: number } = {}) {
  const started = Date.now();
  const { loadForTranslation } = await import('./translate-load');
  const full = await loadForTranslation(projectId);
  if (!full) return { done: [] as string[], left: [] as string[] };
  const entries = collectTexts(full.project, full.risk);
  if (!entries.length) return { done: [], left: [] };
  const hash = hashOf(entries);
  const rows = await getDb().select().from(schema.projectTranslations).where(eq(schema.projectTranslations.projectId, projectId));
  // The language the founder wrote in, found once for these texts.
  let source = rows.find((r) => r.lang === 'src' && r.sourceHash === hash)?.sourceLang ?? null;
  if (!source) {
    source = (await detectLanguage(projectId, entries)) ?? 'other';
    await upsert(projectId, 'src', { sourceHash: hash, status: 'READY', sourceLang: source });
  }
  const todo = LANGS.map((l) => l.code).filter((lang) => lang !== source && coverage(rows.find((r) => r.lang === lang), entries).missing.length > 0);
  const done: string[] = [];
  const left = [...todo];
  // Two languages at a time; a request that has used its time hands the rest over to a fresh one.
  while (left.length) {
    if (opts.budgetMs && Date.now() - started > opts.budgetMs) break;
    const pair = left.splice(0, 2);
    await Promise.all(
      pair.map(async (lang) => {
        const row = (await getDb().select().from(schema.projectTranslations).where(and(eq(schema.projectTranslations.projectId, projectId), eq(schema.projectTranslations.lang, lang))))[0];
        const busy = row?.status === 'RUNNING' && Date.now() - row.updatedAt.getTime() < STALE_MS;
        const rowId = busy ? null : await claim(projectId, lang, hash, row);
        if (!rowId) return;
        await runJob(projectId, lang, rowId, entries, hash, source);
        done.push(lang);
      })
    );
  }
  return { done, left };
}

/**
 * Translates a raise into every language in its own server requests (as many as it takes), so investors find it
 * already in their language. Called when a raise is submitted, when it goes live and by the daily job.
 */
export async function queueTranslations(projectId: string) {
  const { continueInNewRequest } = await import('./agents/continue');
  if (await continueInNewRequest('translate', projectId)) return;
  // No way to start a new request here (local runs, tests): translate in this one.
  await translateAllLanguages(projectId);
}

/** Public raises and raises under review whose translations are missing or out of date (a few per run). */
export async function translateOutdated(limit = 5) {
  const db = getDb();
  const projects = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(inArray(schema.projects.status, ['LIVE', 'FUNDED', 'PENDING_REVIEW', 'SUBMITTED']), isNull(schema.projects.withdrawnAt)))
    .orderBy(desc(schema.projects.updatedAt))
    .limit(200);
  const { loadForTranslation } = await import('./translate-load');
  let queued = 0;
  for (const { id } of projects) {
    if (queued >= limit) break;
    const full = await loadForTranslation(id);
    if (!full) continue;
    const entries = collectTexts(full.project, full.risk);
    if (!entries.length) continue;
    const hash = hashOf(entries);
    const rows = await db.select().from(schema.projectTranslations).where(eq(schema.projectTranslations.projectId, id));
    const source = rows.find((r) => r.lang === 'src' && r.sourceHash === hash)?.sourceLang;
    const complete = !!source && LANGS.every((l) => l.code === source || coverage(rows.find((r) => r.lang === l.code), entries).missing.length === 0);
    if (complete) continue;
    queued++;
    await queueTranslations(id).catch((e) => console.error('[translate] could not queue', id, e instanceof Error ? e.message : e));
  }
  return { queued };
}
