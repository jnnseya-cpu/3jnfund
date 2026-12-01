import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { aliases } from './vitest.aliases';

/** Backend and shared unit tests (no database or HTTP server needed). */
export default defineConfig({
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
  resolve: { alias: { ...aliases, 'server-only': path.resolve(__dirname, './tests/stubs/server-only.ts') } },
});
