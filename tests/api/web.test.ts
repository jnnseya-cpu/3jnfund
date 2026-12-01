import { describe, it, expect } from 'vitest';
import { Client, WEB, uniqueEmail, PNG } from './helpers';

/**
 * The web app and the backend run as separate services. These tests go
 * through the web app (pages, and /api/* forwarded to the backend) to check
 * the two work together.
 */
describe('web app with the separate backend', () => {
  it('serves pages that read data from the backend', async () => {
    const c = new Client(WEB);
    for (const p of ['/', '/projects', '/how-it-works', '/sitemap.xml']) {
      expect((await c.get(p)).status, p).toBe(200);
    }
    expect((await c.get('/projects/no-such-project')).status).toBe(404);
  });

  it('redirects signed-out visitors away from the dashboard', async () => {
    const r = await new Client(WEB).get('/dashboard');
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toContain('/login?next=%2Fdashboard');
  });

  it('forwards sign-up, the session cookie and sign-in state through /api', async () => {
    const c = new Client(WEB);
    const email = uniqueEmail('proxy');
    const r = await c.post('/api/v1/auth/signup', { email, password: 'Secret-pass-1', name: 'Proxy Person', role: 'PROJECT_OWNER', country: 'Kenya' }, { Origin: WEB });
    expect(r.status).toBe(201);
    expect(c.cookie).toMatch(/^jn_session=/);
    const me = await c.get('/api/v1/auth/me');
    expect(me.data.user?.email).toBe(email);
    // Signed-in visitors reach the dashboard page itself.
    expect((await c.get('/dashboard')).status).toBe(200);
  });

  it('keeps the cross-site check working behind the proxy', async () => {
    const c = new Client(WEB);
    const bad = await c.post('/api/v1/auth/login', { email: 'x@test.local', password: 'nope' }, { Origin: 'https://evil.example' });
    expect(bad.status).toBe(403);
  });

  it('streams file uploads through to the backend', async () => {
    const c = new Client(WEB);
    await c.post('/api/v1/auth/signup', { email: uniqueEmail('upload'), password: 'Secret-pass-1', name: 'Uploader', role: 'PROJECT_OWNER', country: 'Kenya' });
    const form = new FormData();
    form.append('purpose', 'project_image');
    form.append('file', new Blob([PNG]), 'pic.png');
    const up = await c.req('POST', '/api/v1/files', form);
    expect(up.status).toBe(201);
    const file = await c.get(`/api/v1/files/${up.data.id}`);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/png');
  });
});
