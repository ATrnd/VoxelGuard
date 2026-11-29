import { defineConfig } from 'vitest/config';

/**
 * The standard test run: everything except the checks that need the internet.
 *
 * The exclusion lives here rather than in the `test` script, so adding a
 * second network test cannot accidentally put it into `npm run check` — a new
 * `*.network.test.ts` is excluded by the pattern the moment it is named.
 *
 * `npm run test:network` uses `vitest.network.config.mjs` to run exactly those.
 */
export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/*.network.test.ts'],
  },
});
