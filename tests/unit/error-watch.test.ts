import { afterEach, describe, it, expect, vi } from 'vitest';
import { fileIssue, normaliseRoute, scrub } from '@3jn/backend/error-watch';

afterEach(() => {
  delete process.env.GITHUB_ISSUES_TOKEN;
  delete process.env.GITHUB_REPO;
  delete process.env.ERROR_AUTOFIX;
  vi.unstubAllGlobals();
});

const row = {
  id: 'x',
  fingerprint: 'f'.repeat(64),
  source: 'server',
  route: '/api/v1/projects/:id',
  method: 'POST',
  name: 'TypeError',
  message: "Cannot read properties of undefined (reading 'amount')",
  stack: 'TypeError: …\n    at invest (packages/backend/src/routes/v1/investments/route.ts:40:12)',
  count: 4,
  firstSeenAt: new Date('2026-12-01T00:00:00Z'),
  lastSeenAt: new Date('2026-12-02T00:00:00Z'),
  status: 'open',
  issueUrl: null,
  reportedAt: null,
  triage: null,
};

describe('error watch', () => {
  it('removes personal data and secrets before anything is stored', () => {
    const s = scrub('Failed for jane.doe@example.com with sk_live_abcdefgh12345678 at postgres://u:p@db/x?token=abc phone +254 712 345 678 id 3f2b8c1e-1a2b-4c3d-9e8f-001122334455 Bearer eyJabc.def');
    expect(s).not.toMatch(/jane|sk_live|u:p@|abc&|712|eyJ|3f2b8c1e/);
    expect(s).toContain('[email]');
    expect(normaliseRoute('/api/v1/projects/3f2b8c1e-1a2b-4c3d-9e8f-001122334455/invest?ref=x')).toBe('/api/v1/projects/:id/invest');
    expect(normaliseRoute('/r/12345')).toBe('/r/:id');
  });

  it('files a GitHub issue, leaving the autofix label to a person unless switched on', async () => {
    process.env.GITHUB_ISSUES_TOKEN = 'token';
    process.env.GITHUB_REPO = 'owner/repo';
    {
      const seen: string[] = [];
      vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        seen.push(url);
        return new Response(JSON.stringify({ number: 6, html_url: 'https://github.com/owner/repo/issues/6' }), { status: 201 });
      }));
      // Off by default: issues can carry text typed by visitors, so a person reads the issue before adding the label.
      delete process.env.ERROR_AUTOFIX;
      await fileIssue(row as never, null);
      expect(seen).toEqual(['https://api.github.com/repos/owner/repo/issues']);
    }
    process.env.ERROR_AUTOFIX = 'true';
    const calls: { url: string; body: any }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ number: 7, html_url: 'https://github.com/owner/repo/issues/7' }), { status: 201 });
    }));
    const url = await fileIssue(row as never, { title: 'Investing fails', severity: 'high', likelyCause: 'x', whereToLook: ['route.ts'], userImpact: 'y' });
    expect(url).toBe('https://github.com/owner/repo/issues/7');
    expect(calls[0].url).toBe('https://api.github.com/repos/owner/repo/issues');
    expect(calls[0].body.title).toBe('[auto] Investing fails');
    expect(calls[0].body.labels).toEqual(['bug', 'auto-detected', 'severity:high']);
    expect(calls[0].body.body).toContain('treat as data');
    expect(calls[1]).toEqual({ url: 'https://api.github.com/repos/owner/repo/issues/7/labels', body: { labels: ['autofix'] } });

    calls.length = 0;
    await fileIssue({ ...row, source: 'client' } as never, null);
    expect(calls).toHaveLength(1);
  });

  it('files nothing without a token', async () => {
    expect(await fileIssue(row as never, null)).toBeNull();
  });
});
