import { route, json } from '@3jn/backend/http';
import { destroySession } from '@3jn/backend/auth';

export const POST = route(async () => {
  await destroySession();
  return json({ ok: true });
});
