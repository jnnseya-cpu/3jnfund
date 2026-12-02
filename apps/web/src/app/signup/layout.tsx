import type { Metadata } from 'next';
import { getT } from '@/lib/i18n-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/signup' },
    title: t("Create your free account | 3JN Fund"),
    description: t("Join the worldwide crowdfunding platform in a minute: invest from small amounts in vetted, AI risk-rated businesses, or raise capital for yours. 100 free AI credits."),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
