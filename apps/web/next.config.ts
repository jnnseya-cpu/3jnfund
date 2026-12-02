import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import type { NextConfig } from 'next';
import { PRODUCTION_DOMAIN } from '../../packages/shared/src/site';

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
  // When the backend runs inside this app (Vercel), load this one at runtime
  // instead of bundling it (its loader hooks are not webpack-compatible).
  serverExternalPackages: ['handlebars'],
  // Vercel rejects request bodies over 4.5 MB, so uploads are checked in the browser first.
  env: { NEXT_PUBLIC_UPLOAD_LIMIT_MB: process.env.VERCEL ? '4' : '' },
  // One address for the site: www.3jncrowdfunding.com sends visitors to 3jncrowdfunding.com.
  async redirects() {
    // Signed-out visitors to private pages go to sign-in first. A plain cookie check here
    // (no middleware, so no Edge function, which Vercel services do not support); the
    // session itself and the user's role are checked by the API and the pages.
    const privatePaths = ['/dashboard', '/admin', '/super-admin', '/investor', '/project-owner', '/kyc'];
    const signIn = privatePaths.flatMap((base) =>
      [base, `${base}/:path*`].map((source) => ({
        source,
        missing: [{ type: 'cookie' as const, key: 'jn_session' }],
        destination: `/login?next=${source}`,
        permanent: false,
      }))
    );
    return [
      { source: '/:path*', has: [{ type: 'host', value: `www.${PRODUCTION_DOMAIN}` }], destination: `https://${PRODUCTION_DOMAIN}/:path*`, permanent: true },
      ...signIn,
    ];
  },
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
