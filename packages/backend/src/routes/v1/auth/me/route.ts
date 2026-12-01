import { route, json } from '@3jn/backend/http';
import { getCurrentUser, toPublicUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const user = await getCurrentUser();
  return json({ user: user ? toPublicUser(user) : null });
});
