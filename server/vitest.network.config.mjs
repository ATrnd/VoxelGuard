import { defineConfig } from 'vitest/config';

/**
 * The checks that really do call the Concordium testnet.
 *
 * Run by hand with `npm run test:network --workspace @voxel-guard/server`, and
 * by nothing else: `npm run check` and the pre-commit hook use the default
 * config, which excludes these. A commit never needs the internet.
 *
 * These are expected to fail when the testnet is down. That is their job.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.network.test.ts'],
    // A real node over the public internet is slower than a stand-in.
    testTimeout: 30000,
  },
});
