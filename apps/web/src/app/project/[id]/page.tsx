import { notFound, redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';

/** Old URL format (/project/<id>): redirect to the canonical /projects/<slug>. */
export default async function LegacyProjectRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await getDb().select({ slug: schema.projects.slug }).from(schema.projects).where(eq(schema.projects.id, id));
  if (!p) notFound();
  redirect(`/projects/${p.slug}`);
}
