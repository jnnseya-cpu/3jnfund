import { defineConfig } from 'vitest/config';
import { aliases } from './vitest.aliases';

/** Frontend and repository tests (jsdom). */
export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./apps/web/src/test/setup.ts'],
    include: ['tests/**/*.test.ts', 'apps/web/src/**/*.test.{ts,tsx}'],
    exclude: ['tests/api/**', 'tests/unit/**', '**/node_modules/**'],
  },
  // React 17+ JSX transform, as Next uses: components do not import React.
  esbuild: { jsx: 'automatic' },
  resolve: { alias: aliases },
});
