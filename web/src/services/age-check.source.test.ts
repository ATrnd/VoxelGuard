/**
 * That no static value import of the SDK can creep into the shipping layer, and
 * that nothing here mints a session.
 *
 * **Scoped to every file in `services`, not to the two that exist today.** A
 * guard naming its own files is bypassed by adding a third, and the invariant
 * is about the layer: `services` ships, so a static value import of
 * `@concordium/web-sdk` anywhere in it puts the SDK and its WebAssembly in the
 * main bundle for every visitor — including the ones who never prove anything.
 * An `import type` is erased and an `await import()` lands in its own chunk;
 * both are fine, and a bare `import { … }` is not.
 *
 * Read as text rather than imported, as `wallet.source.test.ts` and
 * `server/src/scripts.test.ts` are: a test that imported these modules could
 * see what they do, not what they decline to do.
 */

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));

/** The source with its comments removed, so prose is not read as code. */
function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

/** Every module in `services` that ships, excluding its own tests. */
async function shippingModules(): Promise<readonly string[]> {
  const names = await readdir(SRC);
  return names.filter((name) => name.endsWith('.ts') && !name.includes('.test.'));
}

async function codeOf(name: string): Promise<string> {
  return withoutComments(await readFile(`${SRC}${name}`, 'utf8'));
}

describe('the services layer', () => {
  it('has modules for this test to be about', async () => {
    const found = await shippingModules();

    // Without this every assertion below would pass over an empty list — the
    // failure mode that makes a guard like this worthless.
    expect(found).toContain('age-check.ts');
    expect(found).toContain('wallet.ts');
    expect(found.length).toBeGreaterThan(2);
  });

  it('imports the SDK statically nowhere, in any file', async () => {
    for (const name of await shippingModules()) {
      const code = await codeOf(name);

      // A static *value* import. `import type { … } from '@concordium/web-sdk…'`
      // is erased at build and is allowed; this matches the one without `type`.
      const statics = [
        ...code.matchAll(/^\s*import\s+(?!type\b)[^;]*from\s+'@concordium\/[^']+'/gm),
      ];
      const offending = statics
        .map((match) => match[0].trim())
        // The helpers are a small wrapper with no WebAssembly; only the SDK is
        // the thing that must not be static here.
        .filter((line) => line.includes('@concordium/web-sdk'));

      expect(offending, `${name} must not import the SDK statically`).toEqual([]);
    }
  });

  it('reaches the SDK only through a dynamic import, where it reaches it at all', async () => {
    const code = await codeOf('age-check.ts');

    // The positive half. Asserting only the absence of a static import would
    // also pass for a module that had stopped loading the SDK at all, which
    // would mean the request is no longer rebuilt and the wallet gets JSON.
    expect(code).toMatch(/await import\('@concordium\/web-sdk\/wasm'\)/);
  });

  it('loads the SDK from exactly one place', async () => {
    const code = await codeOf('age-check.ts');
    const dynamics = [...code.matchAll(/import\('@concordium\/web-sdk/g)];

    // One site, so there is one thing to stand in for in a test and one chunk
    // rather than one per call site.
    expect(dynamics).toHaveLength(1);
  });

  it('mints no session anywhere', async () => {
    for (const name of await shippingModules()) {
      const code = await codeOf(name);

      // The server mints a session reference and the browser only ever carries
      // it back. A browser that could build one could name a session that is
      // not its own.
      expect(code, `${name} must not build a session reference`).not.toContain('age-20');
      expect(code, `${name} must not build a session reference`).not.toContain('toAgeSession');
    }
  });

  it('draws randomness only where minting is the browser job', async () => {
    const drawing: string[] = [];
    for (const name of await shippingModules()) {
      if ((await codeOf(name)).includes('getRandomValues')) {
        drawing.push(name);
      }
    }

    // **`order-ref.ts` and nothing else.** The two references are not alike and
    // the asymmetry is deliberate: an order is the browser's own bookkeeping,
    // so the browser mints it; a session reference is what an unlocked feature
    // is asked for, so only the server may. A second file drawing randomness is
    // either a second order minter or a browser minting something it must not.
    expect(drawing).toEqual(['order-ref.ts']);
  });

  it('fabricates no unlocked state anywhere', async () => {
    for (const name of await shippingModules()) {
      const code = await codeOf(name);

      // The dangerous direction, and the only one worth a source guard. A
      // service that wrote `unlocked` would be deciding the one thing the
      // server owns; `asGateState` *reads* one, which is why this matches the
      // written form and not the word.
      //
      // Deliberately not guarded: `outcome: 'passed'`, which `age-check.ts`
      // does contain — `asAgeOutcome` rebuilds an outcome it has just
      // validated field by field, which is re-reading rather than deciding. A
      // grep cannot tell those apart, and that the outcome shown is the
      // server's is proved behaviourally in `age-check.test.ts`, where it
      // belongs.
      expect(code, `${name} must not fabricate an unlocked state`).not.toContain(
        "state: 'unlocked'",
      );
    }
  });

  it('passes on no server message as a reason anywhere', async () => {
    for (const name of await shippingModules()) {
      const code = await codeOf(name);

      // A server's own words go to the console for a developer, never into a
      // reason a player is shown.
      expect(code, `${name} must not pass on a server message`).not.toMatch(/reason:\s*detail\(/);
      expect(code, `${name} must not pass on an error message`).not.toMatch(
        /reason:\s*\w+\.message/,
      );
    }
  });
});
