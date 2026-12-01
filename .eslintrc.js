/**
 * One config for the whole repository. Besides code style, it enforces the
 * package boundaries:
 *   packages/shared   pure rules and types: no backend, web, React or Next imports
 *   packages/backend  server code: never imports the web app
 *   apps/web          UI: never imports backend code; it calls the backend over HTTP
 *                     (only app/api/[...path] and lib/backend.ts may load the backend router, for single-service hosts)
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    tsconfigRootDir: __dirname,
    project: ['./apps/web/tsconfig.json', './packages/backend/tsconfig.json', './packages/shared/tsconfig.json', './tsconfig.json'],
  },
  extends: ['next/core-web-vitals', 'plugin:@typescript-eslint/recommended'],
  plugins: ['@typescript-eslint'],
  settings: { next: { rootDir: 'apps/web/' } },
  rules: {
    // Style-level rules are warnings so they are reported without blocking builds.
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'warn',
    'react/no-unescaped-entities': 'warn',
  },
  overrides: [
    {
      files: ['packages/shared/**/*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [
          { group: ['@3jn/backend', '@3jn/backend/*', '@/*'], message: 'Shared code must not depend on the backend or the web app.' },
          { group: ['react', 'react-dom', 'next', 'next/*', 'server-only'], message: 'Shared code must run anywhere: no React, Next or server-only imports.' },
        ] }],
      },
    },
    {
      files: ['packages/backend/**/*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [{ group: ['@/*', '@3jn/web', '@3jn/web/*'], message: 'The backend must not import the web app.' }] }],
      },
    },
    {
      files: ['apps/web/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [{ group: ['@3jn/backend', '@3jn/backend/*', '**/packages/backend/**'], message: 'The web app must not import backend code. Call the backend API (fetch /api/... or backendGet from @/lib/backend).' }] }],
      },
    },
    {
      // The /api route may load the backend's router, to run it in-process on single-service hosts (Vercel).
      files: ['apps/web/src/app/api/*/route.ts', 'apps/web/src/lib/backend.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [{ group: ['@3jn/backend', '@3jn/backend/*', '!@3jn/backend/router', '**/packages/backend/**'], message: 'Only @3jn/backend/router may be loaded here.' }] }],
      },
    },
  ],
};
