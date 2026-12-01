import path from 'node:path';

/** Same package names the apps use, resolved to source for tests. */
export const aliases = {
  '@3jn/backend': path.resolve(__dirname, 'packages/backend/src'),
  '@3jn/shared': path.resolve(__dirname, 'packages/shared/src'),
  '@': path.resolve(__dirname, 'apps/web/src'),
};
