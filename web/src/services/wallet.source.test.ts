/**
 * That the wallet port holds no key, signs nothing, and reads nothing out of a
 * proof.
 *
 * Read as text rather than imported, the way `server/src/scripts.test.ts` reads
 * the server's source: a test that imported the module could see what it does,
 * not what it declines to do.
 *
 * The three things being kept out are different in kind. A **key** in the
 * browser would undo the oldest rule in the project — the server holds the keys
 * and the browser never does. **Signing** would be a second path to a
 * transaction, and every transaction an age check causes is the server's. And
 * **reading an attribute** out of a proof would be the browser learning a
 * birthdate the server deliberately never learns, which is the whole point of a
 * range proof.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));

/** The source with its comments removed. */
function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

async function walletCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}wallet.ts`, 'utf8'));
}

describe('the wallet port', () => {
  it('exists, so this test is about something', async () => {
    // Without this every assertion below would pass over an empty string —
    // the failure mode that makes a guard like this worthless.
    expect(await walletCode()).toContain('createWalletPort');
  });

  it('holds no key and no seed', async () => {
    const code = await walletCode();

    for (const forbidden of ['signingKey', 'privateKey', 'seedPhrase', 'buildBasicAccountSigner']) {
      expect(code, `wallet.ts must not name ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('signs and submits nothing', async () => {
    const code = await walletCode();

    // Signing lives in the server and nowhere else. A browser that reached for
    // a signer would be a second path to the facilitator's account.
    for (const forbidden of [
      'signTransaction',
      'sendTransaction',
      'sign_and_send',
      'signMessage',
      'sendAccountTransaction',
    ]) {
      expect(code, `wallet.ts must not call ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('reads no attribute out of a proof', async () => {
    const code = await walletCode();

    // The server never learns a birthdate; the browser must not be the thing
    // that does. `attributeTag` and `attributeValue` are how one would be read.
    for (const forbidden of [
      'attributeTag',
      'attributeValue',
      'dob',
      'nationalIdNo',
      'firstName',
      'countryOfResidence',
    ]) {
      expect(code, `wallet.ts must not read ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('forms no opinion about an outcome', async () => {
    const code = await walletCode();

    // The server owns every judgement. A port that mentioned an outcome would
    // be forming the second opinion it exists not to have.
    for (const forbidden of ["outcome: 'passed'", "outcome: 'failed'", "outcome: 'unavailable'"]) {
      expect(code, `wallet.ts must not answer ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('pulls no WebAssembly into a bundle, because the SDK is types only', async () => {
    const code = await walletCode();

    // `services` ships. An `import type` is erased; a value import of
    // `@concordium/web-sdk/wasm` would put the SDK's WebAssembly in the
    // production bundle the moment `main.ts` is wired.
    expect(code).toContain('import type { VerificationRequestV1');
    expect(code).not.toMatch(/^import \{[^}]*\} from '@concordium\/web-sdk/m);
  });

  it('passes on no message from the wallet or the extension', async () => {
    const code = await walletCode();

    // A wallet's own error text is read to tell a refusal apart from a
    // failure, and is never handed on: a caller sees one of our own reasons.
    expect(code).not.toContain('reason: error');
    expect(code).not.toMatch(/reason:\s*String\(/);
    expect(code).not.toMatch(/reason:\s*\w+\.message/);
  });
});
