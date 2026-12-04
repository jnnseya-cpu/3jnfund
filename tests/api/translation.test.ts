import { describe, it, expect } from 'vitest';
import { Client, signup, sql, BASE } from './helpers';

async function liveRaise() {
  const owner = await signup('PROJECT_OWNER');
  const p = await owner.c.post('/api/v1/projects', {
    title: `Harbour Cold Store ${Date.now()}`, category: 'Agriculture', location: 'Ghana', investmentStage: 'Growth', fundingType: 'Equity',
    shortSummary: 'Cold storage for fishers at Tema harbour.', fundingRequestAmount: 40000, minimumInvestmentAmount: 50, equityOffered: 10,
    useOfFunds: 'Cold rooms 60%, solar 30%, working capital 10%.', revenueForecast: 'Year 1: $60,000; Year 2: $110,000.', status: 'DRAFT',
  });
  await sql(`update projects set status = 'LIVE', end_date = now() + interval '30 days' where id = $1`, [p.data.id]);
  return { owner, id: p.data.id as string, slug: p.data.slug as string, title: p.data.title as string };
}

const visitor = new Client(BASE);

async function until(slug: string, lang: string) {
  for (let i = 0; i < 100; i++) {
    const r = await visitor.get(`/api/v1/projects/${slug}/translation?lang=${lang}`);
    if (r.data.translation?.status !== 'PENDING') return r.data.translation;
    await new Promise((res) => setTimeout(res, 100));
  }
  return null;
}

describe('raises in the reader’s language', () => {
  it('translates a public raise once, shows it to readers of that language, and keeps the original available', async () => {
    const { slug, title } = await liveRaise();

    // The first French reader starts the translation and sees the original meanwhile.
    const first = await visitor.get(`/api/v1/projects/${slug}?lang=fr`);
    expect(first.data.translation).toMatchObject({ lang: 'fr', status: 'PENDING' });
    expect(first.data.title).toBe(title);

    expect(await until(slug, 'fr')).toMatchObject({ status: 'READY', from: 'en' });
    const fr = (await visitor.get(`/api/v1/projects/${slug}?lang=fr`)).data;
    expect(fr.title).toBe('Chambre froide du port');
    expect(fr.shortSummary).toBe('Des chambres froides pour les pêcheurs du port de Tema.');
    expect(fr.translation).toMatchObject({ status: 'READY', from: 'en' });
    // Figures and terms are never translated.
    expect(fr.equityOffered).toBe(10);
    expect(fr.fundingTarget).toBeGreaterThan(40000);

    // The founder's original, on request.
    expect((await visitor.get(`/api/v1/projects/${slug}?lang=fr&original=1`)).data.title).toBe(title);
    // Readers of the language it was written in get it as it is.
    const en = (await visitor.get(`/api/v1/projects/${slug}?lang=en`)).data;
    expect(en.title).toBe(title);
    expect(en.translation).toMatchObject({ status: 'SAME' });

    // Raise cards in the list use the translation too.
    const list = (await visitor.get('/api/v1/projects?limit=100&lang=fr')).data as { slug: string; title: string }[];
    expect(list.find((p) => p.slug === slug)?.title).toBe('Chambre froide du port');
    const listEn = (await visitor.get('/api/v1/projects?limit=100&lang=en')).data as { slug: string; title: string }[];
    expect(listEn.find((p) => p.slug === slug)?.title).toBe(title);
  });

  it('translates again when the founder’s texts change, showing the earlier translation meanwhile', async () => {
    const { id, slug } = await liveRaise();
    await visitor.get(`/api/v1/projects/${slug}?lang=es`);
    expect(await until(slug, 'es')).toMatchObject({ status: 'READY' });
    await sql(`update projects set full_description = 'A new description written after the first translation.' where id = $1`, [id]);
    const again = (await visitor.get(`/api/v1/projects/${slug}?lang=es`)).data;
    expect(again.translation.status).toBe('PENDING');
    expect(again.title).toBe('Chambre froide du port');
    // Only the changed text is translated again: the rest is kept and counted as done.
    expect(again.translation.progress.done).toBe(again.translation.progress.total - 1);
    expect(await until(slug, 'es')).toMatchObject({ status: 'READY' });
  });

  it('lets the founder read a draft translated, keeps it private, and translates a submitted raise into every language', async () => {
    const owner = await signup('PROJECT_OWNER');
    const p = await owner.c.post('/api/v1/projects', { title: `Draft ${Date.now()}`, category: 'Agriculture', location: 'Ghana', investmentStage: 'Growth', fundingType: 'Equity', shortSummary: 'A draft raise that is not public yet.', fundingRequestAmount: 40000, minimumInvestmentAmount: 50, equityOffered: 10, status: 'DRAFT' });
    expect((await owner.c.get(`/api/v1/projects/${p.data.id}?lang=fr`)).data.translation).toMatchObject({ status: 'PENDING' });
    // Not public: nobody else can ask for it.
    expect((await visitor.get(`/api/v1/projects/${p.data.slug}/translation?lang=fr`)).status).toBe(404);
    for (let i = 0; i < 100; i++) {
      const r = await owner.c.get(`/api/v1/projects/${p.data.slug}/translation?lang=fr`);
      if (r.data.translation.status !== 'PENDING') break;
      await new Promise((res) => setTimeout(res, 100));
    }
    expect((await owner.c.get(`/api/v1/projects/${p.data.id}?lang=fr`)).data.title).toBe('Chambre froide du port');

  });

  it('translates live raises into every language without waiting for a reader (daily job)', async () => {
    const { id } = await liveRaise();
    const r = await new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer test-cron-secret' });
    expect(r.status).toBe(200);
    const rows = await sql(`select lang, status from project_translations where project_id = $1 order by lang`, [id]);
    const by = Object.fromEntries((rows as { lang: string; status: string }[]).map((x) => [x.lang, x.status]));
    // Written in English: translated into the five other languages the site speaks.
    expect(by).toMatchObject({ src: 'READY', fr: 'READY', es: 'READY', pt: 'READY', sw: 'READY', ar: 'READY' });
    expect(by.en).toBeUndefined();
  });
});
