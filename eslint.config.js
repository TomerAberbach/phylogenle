import tomer from '@tomer/eslint-config'

export default [
  ...tomer,
  {
    settings: {
      // Neither Vitest browser mode nor Playwright uses Testing Library, so
      // their `page.getByRole` queries aren't Testing Library queries
      'testing-library/utils-module': `off`,
    },
  },
  {
    // React Router reads the route config at build time, and e2e/ holds only
    // Playwright tests and their helpers
    files: [`app/routes.ts`, `e2e/**`],
    rules: {
      'import/no-extraneous-dependencies': [`error`, { devDependencies: true }],
    },
  },
  {
    // These load data for routes, which throw a Response for React Router's
    // error boundary, as route modules do
    files: [`app/player/load-puzzle.ts`, `app/player/guess-names.ts`],
    rules: {
      '@typescript-eslint/only-throw-error': `off`,
    },
  },
  {
    // The app's modules run in the browser, where localStorage and navigator
    // are standard
    files: [`app/**`],
    rules: {
      'node/no-unsupported-features/node-builtins': [
        `error`,
        { ignores: [`localStorage`, `navigator`] },
      ],
    },
  },
]
