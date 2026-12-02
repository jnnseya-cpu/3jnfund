import type { Metadata } from 'next';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/login' },
    title: t("Sign in | 3JN Fund"),
    description: t("Sign in to your 3JN Fund account to follow your investments, manage your raise and use your AI tools."),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
