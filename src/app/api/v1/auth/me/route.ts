import { route, json } from '@/server/http';
import { getCurrentUser, toPublicUser } from '@/server/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const user = await getCurrentUser();
  return json({ user: user ? toPublicUser(user) : null });
});
