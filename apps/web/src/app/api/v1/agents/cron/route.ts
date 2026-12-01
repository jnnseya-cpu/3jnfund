// Routing only: the handler lives in the backend package (packages/backend/src/routes).
export { GET } from '@3jn/backend/routes/v1/agents/cron/route';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
