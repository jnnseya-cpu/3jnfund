import { notFound, redirect } from 'next/navigation';
import { backendGet } from '@/lib/backend';

/** Old URL format (/project/<id>): redirect to the canonical /projects/<slug>. */
export default async function LegacyProjectRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await backendGet<{ slug: string }>(`/v1/projects/${id}`, { asVisitor: true });
  if (!p) notFound();
  redirect(`/projects/${p.slug}`);
}
