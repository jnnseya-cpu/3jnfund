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

const isDev = process.env.NODE_ENV !== 'production';
// Third parties this site actually loads: the "I am human" check (Cloudflare Turnstile, Google reCAPTCHA,
// hCaptcha), analytics (Google Tag Manager, Meta pixel), bank linking (Plaid) and embedded videos.
const captcha = ['https://challenges.cloudflare.com', 'https://www.google.com', 'https://www.gstatic.com', 'https://js.hcaptcha.com', 'https://*.hcaptcha.com'];
// Scripts only from the captcha providers' script paths: the rest of www.google.com serves pages that can be
// abused to run code on a site that trusts the whole host.
const captchaScripts = ['https://challenges.cloudflare.com', 'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/', 'https://js.hcaptcha.com'];
const analytics = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://connect.facebook.net', 'https://www.facebook.com'];
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ''}${[...captchaScripts, ...analytics, 'https://cdn.plaid.com'].join(' ')}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${[...captcha, ...analytics, 'https://*.plaid.com'].join(' ')}${isDev ? ' ws: http://localhost:*' : ''}`,
  `frame-src ${[...captcha, 'https://cdn.plaid.com', 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://player.vimeo.com', 'https://www.googletagmanager.com'].join(' ')}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The camera is used for the identity-check selfie; nothing else needs device access.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(self), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
];

const nextConfig: NextConfig = {
  // The shared package lives outside this app and is compiled with it.
  experimental: { externalDir: true },
  // Do not advertise the framework.
  poweredByHeader: false,
  outputFileTracingRoot: repoRoot,
  // When the backend runs inside this app (Vercel), load this one at runtime
  // instead of bundling it (its loader hooks are not webpack-compatible).
  serverExternalPackages: ['handlebars', 'nodemailer'],
  // Vercel rejects request bodies over 4.5 MB, so uploads are checked in the browser first.
  env: {
    NEXT_PUBLIC_UPLOAD_LIMIT_MB: process.env.VERCEL ? '4' : '',
    // The commit this build came from, so an open page can tell when a newer version is live.
    NEXT_PUBLIC_BUILD_COMMIT: (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7),
  },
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
      // Security headers on every page and API response.
      { source: '/:path*', headers: securityHeaders },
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
    // Served as they are: the image resizer is not reachable on this hosting (it answered 404, so photos were missing).
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', port: '', pathname: '/**' },
    ],
  },
};

export default nextConfig;
