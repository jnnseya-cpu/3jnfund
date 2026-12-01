/**
 * One config for the whole repository. Besides code style, it enforces the
 * package boundaries:
 *   packages/shared   pure rules and types: no backend, web, React or Next imports
 *   packages/backend  server code: never imports the web app
 *   apps/web          UI: reaches backend API handlers only through app/api routing files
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
      files: ['apps/web/src/**/*.{ts,tsx}'],
      excludedFiles: ['apps/web/src/app/api/**'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [{ group: ['@3jn/backend/routes/*'], message: 'Only app/api routing files may import backend API handlers. Call the API from the browser instead.' }] }],
      },
    },
  ],
};
