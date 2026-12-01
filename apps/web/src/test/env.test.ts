import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Secrets are never committed, so tests cannot require them. Instead this checks
 * that .env.example documents every setting a deployment needs.
 */
describe('Environment configuration', () => {
  const example = fs.readFileSync(path.resolve(__dirname, '../../../../.env.example'), 'utf8');
  const documented = new Set([...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]));

  it.each([
    'DATABASE_URL',
    'NEXT_PUBLIC_BASE_URL',
    'CRON_SECRET',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'ANTHROPIC_API_KEY',
    'OPENAI_API_KEY',
    'GEMINI_API_KEY',
    'TRUST_PROXY',
  ])('.env.example documents %s', (name) => {
    expect(documented.has(name)).toBe(true);
  });
});
