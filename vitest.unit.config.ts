import { defineConfig } from 'vitest/config';
import path from 'path';

/** Server-side unit tests (no database or HTTP server needed). */
export default defineConfig({
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'server-only': path.resolve(__dirname, './tests/stubs/server-only.ts'),
    },
  },
});
