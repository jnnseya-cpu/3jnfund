import type { MetadataRoute } from 'next';

/** Makes the site installable as an app (PWA) on phones and computers. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: '3JN Fund',
    short_name: '3JN Fund',
    description: 'The worldwide crowdfunding platform: own real shares or a cut of the revenue in vetted, AI risk-rated businesses.',
    start_url: '/dashboard?source=app',
    scope: '/',
    display: 'standalone',
    background_color: '#080b17',
    theme_color: '#080b17',
    categories: ['finance', 'business'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Opportunities', url: '/projects?source=app', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Wallet', url: '/dashboard/wallet?source=app', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Start a raise', url: '/dashboard/create-project?source=app', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
