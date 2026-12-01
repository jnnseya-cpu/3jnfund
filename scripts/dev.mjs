#!/usr/bin/env node
/**
 * Runs both services together for local use:
 *   backend  packages/backend  http://localhost:4000  (API only)
 *   web      apps/web          http://localhost:3000  (pages; /api/* is proxied to the backend)
 *
 * `node scripts/dev.mjs` runs both in watch mode; `--start` runs the production
 * builds (run `npm run build` first). In production you would normally run the
 * two services separately: `npm run start:backend` and `npm run start:web`.
 */
import { spawn } from 'node:child_process';

const mode = process.argv.includes('--start') ? 'start' : 'dev';
// PORT is set per service so a PORT in the shell cannot make them clash.
const backendPort = process.env.BACKEND_PORT || '4000';
const webPort = process.env.WEB_PORT || '3000';
const services = [
  { name: 'backend', color: 35, ws: '@3jn/backend', env: { PORT: backendPort } },
  { name: 'web', color: 36, ws: '@3jn/web', env: { PORT: webPort, BACKEND_URL: process.env.BACKEND_URL || `http://localhost:${backendPort}` } },
];

const children = services.map(({ name, color, ws, env }) => {
  const child = spawn('npm', ['run', mode, '-w', ws], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    let buf = '';
    stream.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) process.stdout.write(tag + line + '\n');
    });
  }
  child.on('exit', (code) => {
    process.stdout.write(`${tag}exited with code ${code}\n`);
    shutdown(code ?? 1);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill('SIGTERM');
  setTimeout(() => process.exit(code), 3000).unref();
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
