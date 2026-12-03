/**
 * That an age check never signs outside the signing queue.
 *
 * The SDK offers two calls that would do an age check's anchoring in one line:
 * `VerificationRequestV1.createAndAnchor` and
 * `VerificationAuditRecordV1.registerAnchor`. Both read the signing account's
 * next nonce and sign on their own behalf, which is outside our queue — and the
 * facilitator account also settles payments, so two transactions built against
 * one nonce means one is rejected. A payment must never be the one that loses.
 *
 * `openspec/specs/trust-anchor` makes that prohibition normative. This is what
 * makes it true rather than remembered: it reads the age-check source as text,
 * the way `scripts.test.ts` reads the server's source to prove the by-hand
 * tools cannot ship. A test that imported the modules could not see which calls
 * they decline to make.
 */

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));

/** The calls that would sign outside the queue, by the only name they have. */
const FORBIDDEN = ['createAndAnchor', 'registerAnchor'] as const;

/** Every age-check module that ships, excluding its own tests. */
async function ageModules(): Promise<readonly string[]> {
  const names = await readdir(SRC);
  return names.filter(
    (name) => name.startsWith('age-') && name.endsWith('.ts') && !name.includes('.test.'),
  );
}

describe('the age check', () => {
  it('has modules for this test to be about', async () => {
    // Without this, every assertion below would pass over an empty list and
    // prove nothing — the failure mode that makes a guard like this worthless.
    const found = await ageModules();

    expect(found).toContain('age-proof.ts');
    expect(found).toContain('age-claims.ts');
  });

  it('never calls a library that would sign outside the queue', async () => {
    const modules = await ageModules();

    for (const name of modules) {
      const source = await readFile(`${SRC}${name}`, 'utf8');
      // Stripped of comments first, so that *naming* the forbidden calls in a
      // doc comment — which `age-proof.ts` does, deliberately, to explain why
      // it does not use them — is not read as calling them.
      const code = withoutComments(source);

      for (const call of FORBIDDEN) {
        expect(code, `${name} must not call ${call}`).not.toContain(call);
      }
    }
  });

  it('submits through the shared submitter and the shared queue', async () => {
    // The positive half. Asserting only the absence of the forbidden calls
    // would also pass for a module that signed its own transactions by hand.
    const source = await readFile(`${SRC}age-proof.ts`, 'utf8');
    const code = withoutComments(source);

    expect(code).toContain('submitter.submit');
    expect(code).toContain('queue(');
  });

  it('builds and signs no transaction of its own', async () => {
    const modules = await ageModules();

    for (const name of modules) {
      const code = withoutComments(await readFile(`${SRC}${name}`, 'utf8'));

      // Signing lives in `anchor-node.ts` and nowhere else. An age check that
      // reached for a signer or a nonce would be building a second path to the
      // facilitator's key.
      expect(code, `${name} must not sign`).not.toContain('signTransaction');
      expect(code, `${name} must not build a signer`).not.toContain('buildBasicAccountSigner');
      expect(code, `${name} must not read a nonce`).not.toContain('getNextAccountNonce');
    }
  });

  it('holds a node client in exactly one file', async () => {
    const modules = await ageModules();
    const holding: string[] = [];

    for (const name of modules) {
      const code = withoutComments(await readFile(`${SRC}${name}`, 'utf8'));
      if (code.includes('web-sdk/nodejs') || code.includes('ConcordiumGRPCNodeClient')) {
        holding.push(name);
      }
    }

    // Exactly one, named: the exemption must not quietly widen, and it must
    // not cover a file that no longer needs it either. Everything else in the
    // age check reaches the chain through a seam, which is what makes the
    // mapping that must never call an outage a failure testable with no
    // network at all.
    expect(holding).toEqual(['age-proof-node.ts']);
  });

  it('decides nothing about an outcome in the file that holds the client', async () => {
    const code = withoutComments(await readFile(`${SRC}age-proof-node.ts`, 'utf8'));

    // The judgement of what a result *means* lives behind the seam. If this
    // file started answering outcomes, the rule that an unreachable node is
    // never a failed proof would stop being covered by a test.
    //
    // Matched as `outcome: '…'` rather than as the bare words: this file does
    // read the *library's* `result.type === 'failed'`, which is a different
    // thing entirely and is exactly what it is here to translate. A blunter
    // assertion caught that and would have been wrong.
    for (const outcome of ['passed', 'failed', 'unavailable']) {
      expect(code, `age-proof-node.ts must not answer an outcome`).not.toContain(
        `outcome: '${outcome}'`,
      );
    }
  });

  it('passes on no library or node message as a reason', async () => {
    const modules = await ageModules();

    for (const name of modules) {
      const code = withoutComments(await readFile(`${SRC}${name}`, 'utf8'));

      // A library error can carry a block hash, a credential identifier or an
      // address, and a reason reaches a browser and an append-only record. So
      // reasons are written by us, and nothing reads `.message` off an error.
      expect(code, `${name} must not pass on an error message`).not.toContain('.message');
    }
  });
});

/**
 * The source with its comments removed.
 *
 * Crude on purpose — it is not a parser and does not need to be. What it has to
 * get right is that a forbidden name written in prose, explaining why it is not
 * called, does not read as a call.
 */
function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
