/**
 * Local development: fills in settings from the repository's .env.local (then
 * .env) when those files exist. On a host there are usually no such files and
 * settings come from the environment, which always wins over the files.
 * Import this first in every entry point (server and scripts).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

const here = dirname(fileURLToPath(import.meta.url));
// Works from src/ (tsx), scripts/ and dist/ (bundled): all sit two levels below the repository root.
const roots = [resolve(process.cwd(), '../..'), resolve(here, '../../..'), process.cwd()];
const seen = new Set<string>();
for (const root of roots) {
  for (const name of ['.env.local', '.env']) {
    const file = resolve(root, name);
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    for (const [k, v] of Object.entries(parse(readFileSync(file)))) if (process.env[k] === undefined) process.env[k] = v;
  }
}
