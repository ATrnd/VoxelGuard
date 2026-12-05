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

describe('the anchor pre-flight submits nothing', () => {
  /**
   * Read as text rather than imported, like everything else here: importing it
   * would run it, and running it is what this is about.
   */
  async function preflight(): Promise<string> {
    return readFile(`${SRC}anchor-preflight.script.ts`, 'utf8');
  }

  it('says so in the one line it prints first', async () => {
    // The promise an operator reads before trusting it. Worth failing on if
    // somebody ever quietly takes it out.
    expect(await preflight()).toContain('reads only, submits nothing');
  });

  it('never reaches a submit, with an argument or without one', async () => {
    const source = await preflight();

    // `createAnchorSubmitter` is constructed here, because `registered` is the
    // read this needs. That makes `submit` one property access away, so the
    // absence of that access is the guarantee — there is no branch, argument
    // or section that can reach it.
    expect(source).toContain('submitter.registered(');
    expect(source).not.toMatch(/\.submit\s*\(/);
    expect(source).not.toContain('sendTransaction');
    expect(source).not.toContain('signAndFinalize');
  });

  it('never writes the anchors it reads', async () => {
    const source = await preflight();

    // It holds both indexes and the record. All three are read; appending to
    // any of them from a pre-flight would make the thing it reports on.
    expect(source).toContain('createAgeAnchorIndex(');
    expect(source).not.toMatch(/\.append\s*\(/);
    expect(source).not.toMatch(/\bwriteFile\b|\bappendFile\b/);
  });

  it('tells a transaction the chain never saw from a node it cannot reach', async () => {
    const source = await preflight();

    // Found by hand: the all-zero hash reported "is the node reachable?" at a
    // moment the node was answering perfectly. The code is a fixed name on the
    // SDK's `RpcError` — a string, not `@grpc/grpc-js`'s numeric `status`,
    // which is what the first attempt compared against and why it never
    // matched. The message is still never read; it can carry an address.
    expect(source).toContain(`=== 'NOT_FOUND'`);
    expect(source).toContain('no record of that transaction');
    expect(source).not.toMatch(/error as [^;]*\}\)\.message/);
  });

  it('prints no setting value in any section', async () => {
    const source = await preflight();

    // `startup.ts` permits the port and the network; this permits neither, and
    // certainly not an account or a key. The accounts are passed to the node
    // as arguments, never handed to `say`.
    expect(source).not.toMatch(/say\([^)]*settings\./);
    expect(source).not.toContain('facilitatorSigningKey');
  });
});
