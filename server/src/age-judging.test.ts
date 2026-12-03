/**
 * That judging never calls an outage a failure, and never calls a bad proof an
 * outage.
 *
 * The asymmetry under test is a rule about people, not about code: `failed`
 * means "you are not old enough", and saying that because a node blinked would
 * be a lie told to a player. So every doubt resolves to `unavailable`, which
 * claims nothing and lets them try again, and only an answer the node was
 * demonstrably present for becomes `failed`.
 *
 * `createChecked` is what makes this delicate: it answers the same shape for a
 * bad proof and for a node it could not reach, because the anchor check and the
 * claims check each catch their own network errors. Everything below is about
 * that one ambiguity.
 */

import { TransactionHash } from '@concordium/web-sdk';
import type { VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeSessionRef } from '@voxel-guard/shared-types';
import { describe, expect, it } from 'vitest';

import { ageClaims, ageContext } from './age-claims.js';
import {
  createAgeJudging,
  disclosedIn,
  type AgeChecked,
  type AgeChecker,
  type ProvenStatement,
} from './age-proof.js';

const TRANSACTION = 'b'.repeat(64);
const RECORD_HASH = 'c'.repeat(64);

/** The audit anchor's bytes, as the library would have encoded them. */
const AUDIT_ANCHOR = new Uint8Array([1, 2, 3]);

/** The request a check was begun with, as §3 would have built it. */
function issuedRequest(): VerificationRequestV1.Type {
  return VerificationRequestV1.create(
    ageContext('age-session-1' as AgeSessionRef, new Uint8Array(32).fill(1), 18),
    ageClaims('testnet', 18, [0, 1]),
    TransactionHash.fromHexString(TRANSACTION),
  );
}

/**
 * A presentation, as far as judging is concerned.
 *
 * Opaque here on purpose: what a presentation *is* is the library's business,
 * and every assertion in this file is about what the server does with the
 * library's verdict. The shapes a presentation can take are exercised against
 * the real library in the by-hand round.
 */
const PRESENTATION = {} as VerifiablePresentationV1.JSON;

/** One statement, as a presentation proves it. */
function proved(statement: ProvenStatement): readonly ProvenStatement[] {
  return [statement];
}

const PROVED_A_RANGE: readonly ProvenStatement[] = proved({
  type: 'AttributeInRange',
  attributeTag: 'dob',
  lower: '18000101',
  upper: '20081204',
});

const DISCLOSED_A_VALUE: readonly ProvenStatement[] = proved({
  type: 'AttributeValue',
  attributeTag: 'dob',
  attributeValue: '19900101',
});

/** A checker that answers exactly what a test tells it to. */
function checkerThat(options: {
  readonly answering?: boolean | readonly boolean[] | 'throws';
  readonly check?: AgeChecked | 'throws' | 'hangs';
}): AgeChecker & { readonly asked: () => number; readonly checked: () => number } {
  // Normalised without `Array.isArray`, which widens a readonly union to
  // `any[]` and takes the types with it.
  const given = options.answering;
  const answers: boolean[] =
    typeof given === 'boolean'
      ? [given]
      : given === undefined || given === 'throws'
        ? [true]
        : [...given];
  let asked = 0;
  let checked = 0;

  return {
    asked: () => asked,
    checked: () => checked,
    answering: (): Promise<boolean> => {
      asked += 1;
      if (options.answering === 'throws') {
        return Promise.reject(new Error('the node refused the connection'));
      }
      const next = answers.length > 1 ? answers.shift() : answers[0];
      return Promise.resolve(next !== false);
    },
    check: (): Promise<AgeChecked> => {
      checked += 1;
      const outcome = options.check ?? {
        outcome: 'checked',
        recordHash: RECORD_HASH,
        auditAnchor: AUDIT_ANCHOR,
        proven: PROVED_A_RANGE,
      };
      if (outcome === 'throws') {
        return Promise.reject(new Error('something nobody expected'));
      }
      if (outcome === 'hangs') {
        return new Promise<AgeChecked>(() => {
          // Never settles. The deadline is what ends this.
        });
      }
      return Promise.resolve(outcome);
    },
  };
}

function judging(checker: AgeChecker, timeoutMs = 1000): ReturnType<typeof createAgeJudging> {
  return createAgeJudging({ checker, timeoutMs });
}

describe('a proof that holds', () => {
  it('passes, naming the anchor transaction and the record hash', async () => {
    const outcome = await judging(checkerThat({}))(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({
      outcome: 'passed',
      anchorTransaction: TRANSACTION,
      recordHash: RECORD_HASH,
    });
  });

  it('says nothing about the holder', async () => {
    const outcome = await judging(checkerThat({}))(issuedRequest(), PRESENTATION);

    const asText = JSON.stringify(outcome);
    expect(asText).not.toMatch(/\d{8}/);
    expect(asText).not.toContain('dob');
    expect(asText).not.toContain('age-session-1');
  });
});

describe('what maps to failed, and only this', () => {
  it('fails when the library rejects the proof and the node is still answering', async () => {
    const checker = checkerThat({ check: { outcome: 'rejected', reason: 'whatever it said' } });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({ outcome: 'failed', reason: 'the proof did not hold' });
  });

  it('asks the node again before it calls a rejection a failure', async () => {
    const checker = checkerThat({ check: { outcome: 'rejected', reason: 'no' } });
    await judging(checker)(issuedRequest(), PRESENTATION);

    // Twice: once before judging, once after the rejection. The second ask is
    // the whole mechanism — without it a caught network error inside the
    // library is indistinguishable from a bad proof.
    expect(checker.asked()).toBe(2);
  });

  it('passes on no detail from the library, whatever it said', async () => {
    const checker = checkerThat({
      check: { outcome: 'rejected', reason: 'block 9f3a… credential 0xdead… account 4JPYw1tF' },
    });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    // A library message can carry a block hash, a credential identifier or an
    // address, and this reason reaches a browser and an append-only record.
    expect(outcome).toEqual({ outcome: 'failed', reason: 'the proof did not hold' });
  });

  it('fails a verified proof that disclosed a value, and keeps the value', async () => {
    const checker = checkerThat({
      check: {
        outcome: 'checked',
        recordHash: RECORD_HASH,
        auditAnchor: AUDIT_ANCHOR,
        proven: DISCLOSED_A_VALUE,
      },
    });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({
      outcome: 'failed',
      reason: 'the proof disclosed an attribute value',
    });
    // Verified and still refused — and the value does not survive the refusal,
    // nor does the tag, which would narrow what was disclosed.
    expect(JSON.stringify(outcome)).not.toContain('19900101');
    expect(JSON.stringify(outcome)).not.toContain('dob');
  });

  it('gives a disclosed proof no transaction and no record hash', async () => {
    const checker = checkerThat({
      check: {
        outcome: 'checked',
        recordHash: RECORD_HASH,
        auditAnchor: AUDIT_ANCHOR,
        proven: DISCLOSED_A_VALUE,
      },
    });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    // The shape has nowhere to put them, and this is the failing direction that
    // proves the shape is the one in use.
    expect('anchorTransaction' in outcome).toBe(false);
    expect('recordHash' in outcome).toBe(false);
  });
});

describe('what maps to unavailable, and never to failed', () => {
  it('is unavailable when the node is not answering before judging', async () => {
    const checker = checkerThat({ answering: false });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({
      outcome: 'unavailable',
      reason: 'the chain could not be asked about the proof',
    });
    // And nothing was judged, so nothing was concluded about the player.
    expect(checker.checked()).toBe(0);
  });

  it('is unavailable when asking the node throws', async () => {
    const outcome = await judging(checkerThat({ answering: 'throws' }))(
      issuedRequest(),
      PRESENTATION,
    );

    expect(outcome.outcome).toBe('unavailable');
  });

  it('is unavailable when judging is slower than the deadline', async () => {
    const outcome = await judging(checkerThat({ check: 'hangs' }), 20)(
      issuedRequest(),
      PRESENTATION,
    );

    expect(outcome).toEqual({
      outcome: 'unavailable',
      reason: 'the chain did not answer about the proof in time',
    });
  });

  it('is unavailable when judging throws something nobody expected', async () => {
    const outcome = await judging(checkerThat({ check: 'throws' }))(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({
      outcome: 'unavailable',
      reason: 'the proof could not be judged',
    });
  });

  it('is unavailable when a rejection turns out to have been the node dying', async () => {
    // The case the whole design exists for: the library caught a network error
    // inside its own anchor check and handed back the same shape a bad proof
    // produces. Answering, then not answering, is exactly that sequence.
    const checker = checkerThat({
      answering: [true, false],
      check: { outcome: 'rejected', reason: 'could not reach the node' },
    });
    const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

    expect(outcome).toEqual({
      outcome: 'unavailable',
      reason: 'the chain could not be asked about the proof',
    });
  });

  it('never says failed on any path where the node was in doubt', async () => {
    const doubtful: readonly AgeChecker[] = [
      checkerThat({ answering: false }),
      checkerThat({ answering: 'throws' }),
      checkerThat({ check: 'throws' }),
      checkerThat({
        answering: [true, false],
        check: { outcome: 'rejected', reason: 'anything' },
      }),
    ];

    for (const checker of doubtful) {
      const outcome = await judging(checker, 20)(issuedRequest(), PRESENTATION);
      expect(outcome.outcome).toBe('unavailable');
      expect(outcome.outcome).not.toBe('failed');
    }
  });

  it('carries a reason and no evidence, so it cannot be read either way', async () => {
    const outcome = await judging(checkerThat({ answering: false }))(issuedRequest(), PRESENTATION);

    expect('reason' in outcome).toBe(true);
    expect('anchorTransaction' in outcome).toBe(false);
    expect('recordHash' in outcome).toBe(false);
  });

  it('lets the player try again, because nothing was concluded', async () => {
    // An unavailable outcome is not a verdict, so a second attempt against a
    // node that has come back answers normally.
    const silent = await judging(checkerThat({ answering: false }))(issuedRequest(), PRESENTATION);
    const recovered = await judging(checkerThat({}))(issuedRequest(), PRESENTATION);

    expect(silent.outcome).toBe('unavailable');
    expect(recovered.outcome).toBe('passed');
  });
});

describe('the two are told apart', () => {
  it('reports a bad proof and a silent node differently for the same library answer', async () => {
    const rejection: AgeChecked = { outcome: 'rejected', reason: 'the same message both times' };

    const badProof = await judging(checkerThat({ answering: true, check: rejection }))(
      issuedRequest(),
      PRESENTATION,
    );
    const deadNode = await judging(checkerThat({ answering: [true, false], check: rejection }))(
      issuedRequest(),
      PRESENTATION,
    );

    // Identical input from the library, two different answers — which is the
    // entire point, and the thing a straight mapping would get wrong.
    expect(badProof.outcome).toBe('failed');
    expect(deadNode.outcome).toBe('unavailable');
  });

  it('does not let a slow node become a young player', async () => {
    const outcome = await judging(checkerThat({ check: 'hangs' }), 20)(
      issuedRequest(),
      PRESENTATION,
    );

    expect(outcome.outcome).not.toBe('failed');
  });
});

describe('the four ways a proof is genuinely invalid', () => {
  /**
   * Each of the checks `createChecked` makes, as a rejection reaching the
   * mapping with the node answering.
   *
   * **What this proves and what it does not.** It proves the server calls each
   * of these a failure rather than an outage, which is the decision that is
   * ours. It does not prove the library *detects* them — that an altered
   * presentation really fails cryptographic verification is the library's job,
   * and confirming it needs a real wallet and a real node, which is the by-hand
   * round in `age-proof-browser`.
   */
  const invalid = [
    ['the presentation does not verify', 'cryptographic verification failed'],
    ['a credential is not active', 'one or more credentials is not active'],
    ['the request anchor is not on the chain', 'request anchor hash verification failed'],
    ['a different statement was proven', 'mismatch when comparing atomic statements'],
  ] as const;

  for (const [what, libraryWouldSay] of invalid) {
    it(`fails when ${what}`, async () => {
      const checker = checkerThat({
        answering: true,
        check: { outcome: 'rejected', reason: libraryWouldSay },
      });
      const outcome = await judging(checker)(issuedRequest(), PRESENTATION);

      expect(outcome).toEqual({ outcome: 'failed', reason: 'the proof did not hold' });
    });
  }

  it('calls none of them an outage', async () => {
    for (const [, libraryWouldSay] of invalid) {
      const outcome = await judging(
        checkerThat({ answering: true, check: { outcome: 'rejected', reason: libraryWouldSay } }),
      )(issuedRequest(), PRESENTATION);

      // The other direction of the rule: a genuinely bad proof must not be
      // excused as an outage either, or the gate would never refuse anybody.
      expect(outcome.outcome).toBe('failed');
    }
  });

  it('tells each of them apart from the same cause with a dead node', async () => {
    for (const [, libraryWouldSay] of invalid) {
      const rejection: AgeChecked = { outcome: 'rejected', reason: libraryWouldSay };
      const live = await judging(checkerThat({ answering: true, check: rejection }))(
        issuedRequest(),
        PRESENTATION,
      );
      const dead = await judging(checkerThat({ answering: [true, false], check: rejection }))(
        issuedRequest(),
        PRESENTATION,
      );

      expect(live.outcome).toBe('failed');
      expect(dead.outcome).toBe('unavailable');
    }
  });
});

describe('disclosedIn', () => {
  it('finds nothing in statements that disclose nothing', () => {
    expect(disclosedIn(PROVED_A_RANGE)).toBeNull();
  });

  it('finds a disclosed attribute and names only its tag', () => {
    expect(disclosedIn(DISCLOSED_A_VALUE)).toBe('dob');
  });

  it('finds a disclosure hidden among well-formed statements', () => {
    const mixed = [...PROVED_A_RANGE, ...DISCLOSED_A_VALUE];

    // Independent of the library's own comparison, which today would also
    // reject this as a mismatch against a range-only request. This check must
    // not depend on that staying true.
    expect(disclosedIn(mixed)).toBe('dob');
  });

  it('finds nothing in no statements at all', () => {
    expect(disclosedIn([])).toBeNull();
  });
});
