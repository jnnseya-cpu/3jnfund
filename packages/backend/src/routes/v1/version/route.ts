import { route, json } from '@3jn/backend/http';

export const dynamic = 'force-dynamic';

/** Which code is running (the git commit Vercel built), so anyone can check a fix has been deployed. */
export const GET = route(async () =>
  json({
    commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7),
    message: process.env.VERCEL_GIT_COMMIT_MESSAGE?.split('\n')[0] ?? null,
    environment: process.env.VERCEL_ENV ?? 'local',
  })
);
