import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import type { NextConfig } from 'next';

const repoRoot = path.resolve(__dirname, '../..');

// One .env.local at the repository root serves the web app and the backend scripts.
// Next only reads env files from this folder, so fill in anything not already set
// (real environment variables, e.g. on a host, always win).
for (const file of ['.env.local', '.env']) {
  const full = path.join(repoRoot, file);
  if (!fs.existsSync(full)) continue;
  for (const [key, value] of Object.entries(parse(fs.readFileSync(full)))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const nextConfig: NextConfig = {
  // The shared package lives outside this app and is compiled with it.
  experimental: { externalDir: true },
  outputFileTracingRoot: repoRoot,
  // /api/* is forwarded to the backend service by src/app/api/[...path]/route.ts,
  // which reads BACKEND_URL at runtime (rewrites would fix it at build time).
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', port: '', pathname: '/**' },
    ],
  },
};

export default nextConfig;
