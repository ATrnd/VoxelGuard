import { defineConfig } from 'vitest/config';

/**
 * The shared registry client's own tests. No network: the one seam this module
 * has is `fetch`, and every case supplies it.
 */
export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/*.network.test.ts'],
  },
});
