import { readFileSync } from 'node:fs';
// Imported rather than taken as a global: config files are outside the lint
// config's Node-globals block, so a bare `URL` is an undefined name there.
import { URL } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

/**
 * The agent's checks that really do call the Concordium testnet.
 *
 * Run by hand with `npm run test:network --workspace @voxel-guard/agent`, and
 * by nothing else: `npm run check` and the pre-commit hook use the default
 * config, which excludes these. A commit never needs the internet.
 *
 * These are expected to fail when the testnet is down. That is their job.
 */

/**
 * The settings from `.env`, for the checks that need real ones.
 *
 * The read-only chain checks here carry their own testnet config inline. The
 * live paid-order check does not: it reads settings through the agent's own
 * reader, like the agent itself, and `vitest` is not started through
 * `node --env-file` so nothing would otherwise populate them.
 *
 * `node:util`'s own parser, so the format cannot drift from what
 * `--env-file` accepts. Absent or unreadable is not an error here — the
 * checks that need a setting say which one is missing, by name, and the ones
 * that do not still run.
 *
 * **Nothing here prints, logs or returns a value to a reporter.** The parsed
 * object goes straight into vitest's `env` and is never iterated for output.
 */
function settingsFromEnvFile() {
  try {
    return parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8'));
  } catch {
    return {};
  }
}

export default defineConfig({
  test: {
    include: ['src/**/*.network.test.ts'],
    // A real node over the public internet is slower than a stand-in.
    testTimeout: 30000,
    env: settingsFromEnvFile(),
  },
});
