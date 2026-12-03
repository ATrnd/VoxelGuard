/**
 * That the by-hand scripts cannot reach anything that ships.
 *
 * One of them rewrites the trust record so the anchor can be seen catching it.
 * A tool like that is fine on a developer's terminal and must be impossible
 * anywhere else — so this is the server's version of the web side grepping its
 * `dist` for the dev sentinel, and the same shape as
 * `payment.network.test.ts` asserting its own exclusion from `npm run check`.
 *
 * It reads configuration and source as text rather than importing anything: a
 * test that imported a script would run it.
 */

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));
const SERVER = fileURLToPath(new URL('..', import.meta.url));

/** Every `*.script.ts` in the server's source. */
async function scripts(): Promise<readonly string[]> {
  const names = await readdir(SRC);
  return names.filter((name) => name.endsWith('.script.ts'));
}

describe('the by-hand scripts', () => {
  it('exist, so this test is about something', async () => {
    // If the scripts are ever renamed or removed, the assertions below would
    // pass over an empty list and prove nothing at all.
    const found = await scripts();

    expect(found).toContain('tamper-log.script.ts');
    expect(found).toContain('anchor-preflight.script.ts');
  });

  it('are excluded from what the build emits', async () => {
    const build = await readFile(`${SERVER}tsconfig.build.json`, 'utf8');

    expect(build).toContain('src/**/*.script.ts');
  });

  it('are never imported by anything that does ship', async () => {
    // The real guarantee. The exclusion above keeps the script files out of
    // `dist`; this keeps a shipped module from pulling one in, which would put
    // its code in `dist` under another name.
    const names = (await readdir(SRC)).filter(
      (name) => name.endsWith('.ts') && !name.endsWith('.script.ts') && !name.endsWith('.test.ts'),
    );

    for (const name of names) {
      const source = await readFile(`${SRC}${name}`, 'utf8');
      const imports = [...source.matchAll(/from '\.\/([^']+)'/g)].map((match) => match[1] ?? '');

      expect(imports.filter((from) => from.includes('.script'))).toEqual([]);
    }
  });

  it('are not reachable through any route', async () => {
    // Pressing something in a browser must never be able to rewrite the
    // record. The tamper tool is a terminal command and nothing else.
    const http = await readFile(`${SRC}http.ts`, 'utf8');

    expect(http).not.toContain('tamper');
    expect(http).not.toContain('.script');
  });

  it('do not appear in a build that has been made', async () => {
    // Only meaningful once somebody has run `npm run build`; skipped rather
    // than failed when there is no `dist`, because a missing build is not a
    // leak.
    const emitted = await readdir(`${SERVER}dist`).catch(() => null);
    if (emitted === null) {
      return;
    }

    expect(emitted.filter((name) => name.includes('.script.'))).toEqual([]);
    expect(emitted.filter((name) => name.includes('tamper'))).toEqual([]);
  });
});
