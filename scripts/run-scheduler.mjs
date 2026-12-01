#!/usr/bin/env node
/**
 * Calls the backend's scheduled job once and exits. Run it hourly from any
 * scheduler (Render cron job, a Docker host's crontab, GitHub Actions…).
 *
 * Needs BACKEND_URL (e.g. http://localhost:4000, or a host:port) and CRON_SECRET.
 * No dependencies, so it runs without `npm install`.
 */
const raw = (process.env.BACKEND_URL || 'http://localhost:4000').trim().replace(/\/+$/, '');
const base = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
const secret = process.env.CRON_SECRET;

if (!secret) {
  console.error('CRON_SECRET is not set.');
  process.exit(1);
}

const started = Date.now();
try {
  const res = await fetch(`${base}/api/v1/agents/cron`, {
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(10 * 60_000),
  });
  const body = await res.text();
  console.log(`Scheduled job: HTTP ${res.status} in ${Math.round((Date.now() - started) / 1000)}s`);
  console.log(body.slice(0, 4000));
  process.exit(res.ok ? 0 : 1);
} catch (e) {
  console.error(`Could not reach the backend at ${base}:`, e instanceof Error ? e.message : e);
  process.exit(1);
}
