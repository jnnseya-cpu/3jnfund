import type { Metadata } from 'next';

/** Connection approval pages are private to the signed-in founder: never indexed. */
export const metadata: Metadata = { title: 'Connect to Niche Finder | 3JN Fund', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
