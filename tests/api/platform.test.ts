import { describe, it, expect } from 'vitest';
import { signup, staff } from './helpers';

describe('platform settings', () => {
  it('shows what is set up and the fixed rules to staff only, never secret values', async () => {
    const { c: investor } = await signup();
    expect((await investor.get('/api/v1/admin/platform')).status).toBe(403);
    const { c: admin } = await staff('ADMIN');
    const r = await admin.get('/api/v1/admin/platform');
    expect(r.status).toBe(200);
    expect(r.data.controls.investmentsPaused).toBe(false);
    expect(r.data.integrations.find((i: { name: string }) => i.name === 'Email').on).toBe(true);
    expect(JSON.stringify(r.data.rules)).toMatch(/51%/);
    expect(JSON.stringify(r.data)).not.toMatch(/sk_|whsec_/);
    // Only the super admin can pause investments.
    expect((await admin.put('/api/v1/admin/platform', { investmentsPaused: true })).status).toBe(403);
  });

  it('pauses new investments with a message, and opens them again', async () => {
    const { c: boss } = await staff('SUPER_ADMIN');
    const { c: investor } = await signup();
    const paused = await boss.put('/api/v1/admin/platform', { investmentsPaused: true, pauseMessage: 'Back at 6pm.' });
    expect(paused.status).toBe(200);
    try {
      const r = await investor.post('/api/v1/investments', { projectId: '00000000-0000-0000-0000-000000000000', amount: 100, acceptRisk: true });
      expect(r.status).toBe(503);
      expect(r.data.code).toBe('INVESTMENTS_PAUSED');
      expect(r.data.error).toBe('Back at 6pm.');
    } finally {
      expect((await boss.put('/api/v1/admin/platform', { investmentsPaused: false })).status).toBe(200);
    }
    const r = await investor.post('/api/v1/investments', { projectId: '00000000-0000-0000-0000-000000000000', amount: 100, acceptRisk: true });
    expect(r.data.code).not.toBe('INVESTMENTS_PAUSED');
  });
});
