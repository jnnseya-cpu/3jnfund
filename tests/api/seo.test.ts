import { describe, it, expect } from 'vitest';
import { Client, signup, staff, approveKyc } from './helpers';

const article = {
  title: 'Equity crowdfunding explained: how to invest in startups worldwide',
  metaTitle: 'Equity Crowdfunding Explained | 3JN Fund',
  metaDescription: 'How equity crowdfunding works, what you own, how returns can come and the risks to know before you invest in startups anywhere in the world.',
  keywords: ['equity crowdfunding', 'invest in startups'],
  excerpt: 'What you own, how returns can come, and the risks.',
  contentMarkdown: '# Equity crowdfunding explained\n\nEquity crowdfunding lets many people buy small stakes in a company. '.repeat(3) + '\n\n## The risks\n\nCapital is at risk.',
};

describe('journal (AI blog) for search engines', () => {
  it('keeps drafts private, publishes on request and lists published articles in the sitemap', async () => {
    const admin = await staff('ADMIN');
    const created = await admin.c.post('/api/v1/admin/blog', article);
    expect(created.status).toBe(201);
    const { id, slug } = created.data;
    expect(slug).toBe('equity-crowdfunding-explained-how-to-invest-in-startups-worldwide');

    const visitor = new Client();
    expect((await visitor.get(`/api/v1/blog/${slug}`)).status).toBe(404);
    expect((await visitor.get('/api/v1/blog')).data.posts.some((p: any) => p.slug === slug)).toBe(false);
    // Staff can preview the draft.
    expect((await admin.c.get(`/api/v1/blog/${slug}`)).status).toBe(200);

    // Only staff can write articles.
    const { c: investor } = await signup('INVESTOR');
    expect((await investor.post('/api/v1/admin/blog', article)).status).toBe(403);

    const pub = await admin.c.req('PATCH', `/api/v1/admin/blog/${id}`, { status: 'published' });
    expect(pub.data.status).toBe('published');
    expect(pub.data.publishedAt).toBeTruthy();
    const read = await visitor.get(`/api/v1/blog/${slug}`);
    expect(read.status).toBe(200);
    expect(read.data.contentMarkdown).toContain('Capital is at risk');
    expect((await visitor.get('/api/v1/blog')).data.posts[0].slug).toBe(slug);
    expect((await visitor.get('/api/v1/sitemap')).data.posts.map((p: any) => p.slug)).toContain(slug);

    // The same title gets its own address.
    const again = await admin.c.post('/api/v1/admin/blog', article);
    expect(again.data.slug).toBe(`${slug}-2`);

    expect((await admin.c.req('DELETE', `/api/v1/admin/blog/${again.data.id}`)).status).toBe(200);
    expect((await admin.c.get(`/api/v1/blog/${again.data.slug}`)).status).toBe(404);
  });
});

describe('AI search text for raises', () => {
  it('is written when a raise goes live and returned with the public raise', async () => {
    const admin = await staff('ADMIN');
    // A person decides here (other tests may have left the AI reviewer in automatic mode).
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await owner.c.post('/api/v1/projects', {
      title: 'Kivu Highlands Coffee Exports', category: 'Agriculture', location: 'Rwanda', investmentStage: 'Growth', fundingType: 'Equity',
      shortSummary: 'Specialty coffee washing stations in Rwanda.', fundingRequestAmount: 50000, minimumInvestmentAmount: 50, equityOffered: 10,
      founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    const decided = await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' });
    expect(decided.status, JSON.stringify(decided.data)).toBe(200);

    const t0 = Date.now();
    let seo: any = null;
    while (!seo && Date.now() - t0 < 15_000) {
      seo = (await new Client().get(`/api/v1/projects/${p.data.slug}`)).data.seo;
      if (!seo) await new Promise((r) => setTimeout(r, 250));
    }
    expect(seo).toBeTruthy();
    expect(seo.title.length).toBeLessThanOrEqual(60);
    expect(seo.description.length).toBeLessThanOrEqual(160);
    expect(seo.keywords.length).toBeGreaterThan(3);
  });
});
