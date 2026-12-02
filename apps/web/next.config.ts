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
  // When the backend runs inside this app (Vercel), load this one at runtime
  // instead of bundling it (its loader hooks are not webpack-compatible).
  serverExternalPackages: ['handlebars', 'nodemailer'],
  // Vercel rejects request bodies over 4.5 MB, so uploads are checked in the browser first.
  env: { NEXT_PUBLIC_UPLOAD_LIMIT_MB: process.env.VERCEL ? '4' : '' },
  // www vs. bare domain is left to the host's domain settings (on Vercel: Settings > Domains).
  // Redirecting here as well would loop when the host redirects the other way.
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
    // Old Firebase-era addresses now live under /dashboard.
    const legacy = [
      ['/admin/kyc', '/dashboard/admin/approvals'],
      ['/investor/portfolio', '/dashboard/portfolio'],
      ['/project-owner/projects/create', '/dashboard/create-project'],
      ['/super-admin/:path*', '/dashboard/admin/settings'],
      ['/super-admin', '/dashboard/admin/settings'],
      ['/admin/:path*', '/dashboard'],
      ['/admin', '/dashboard'],
      ['/investor/:path*', '/dashboard'],
      ['/investor', '/dashboard'],
      ['/project-owner/:path*', '/dashboard'],
      ['/project-owner', '/dashboard'],
      // Old duplicate listing pages: everything open is on Opportunities.
      ['/explore', '/projects'],
      ['/marketplace', '/projects'],
    ].map(([source, destination]) => ({ source, destination, permanent: true }));
    return [
      ...signIn.filter((r) => r.source.startsWith('/dashboard') || r.source.startsWith('/kyc')),
      ...legacy,
    ];
  },
  // The service worker must always be fetched fresh, so app updates reach installed copies quickly.
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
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
