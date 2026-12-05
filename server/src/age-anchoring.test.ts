import { chmod, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { VerificationAuditRecordV1 } from '@concordium/web-sdk/wasm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createAgeAnchorIndex } from './age-anchor-index.js';
import { createAgeAnchoring } from './age-anchoring.js';
import { createAgeJudging, type AgeChecked, type AgeChecker } from './age-proof.js';
import { createAnchorIndex } from './anchor-index.js';
import type { AnchorSubmitter, RegisteredData } from './anchor.js';
import { MAX_REGISTER_DATA_BYTES } from './anchor-bytes.js';
import { createSigningQueue } from './signing-queue.js';

const TRANSACTION = 'd'.repeat(64);
const RECORD_HASH = 'e'.repeat(64);

/**
 * The audit anchor's bytes, built the way the library builds them.
 *
 * Hand-encoded CBOR for a hash we choose, so a test can read a type and a
 * version out of it without a real audit record — which needs a real proof.
 * The shape is asserted against the library's own decoder below, so this
 * fixture cannot quietly stop being what the library would produce.
 */
function auditAnchorFor(hashHex: string): Uint8Array {
  // a3 = map(3); then the three pairs the library writes.
  const hash = Buffer.from(hashHex, 'hex');
  return Buffer.concat([
    Buffer.from('a364686173685820', 'hex'), // {"hash": bytes(32)
    hash,
    Buffer.from('64747970656643434456414167766572'.concat('73696f6e01'), 'hex'), // "type":"CCDVAA","version":1}
  ]);
}

const AUDIT_ANCHOR = auditAnchorFor(RECORD_HASH);

function submitterThat(options: { readonly throws?: boolean }): AnchorSubmitter & {
  readonly submitted: Uint8Array[];
} {
  const submitted: Uint8Array[] = [];
  return {
    submitted,
    submit: (data: Uint8Array): Promise<string> => {
      if (options.throws === true) {
        return Promise.reject(new Error('the node said no'));
      }
      submitted.push(data);
      return Promise.resolve(TRANSACTION);
    },
    registered: (): Promise<RegisteredData> =>
      Promise.resolve({ state: 'final', data: new Uint8Array() }),
  };
}

/** A checker that answers a pass, a rejection, or a pass that disclosed. */
function checkerAnswering(checked: AgeChecked): AgeChecker {
  return {
    answering: (): Promise<boolean> => Promise.resolve(true),
    check: (): Promise<AgeChecked> => Promise.resolve(checked),
  };
}

const A_PASS: AgeChecked = {
  outcome: 'checked',
  recordHash: RECORD_HASH,
  auditAnchor: AUDIT_ANCHOR,
  proven: [{ type: 'AttributeInRange', attributeTag: 'dob', lower: '18000101', upper: '20081204' }],
};

describe('the fixture', () => {
  it('is what the library would have produced', () => {
    // Without this the tests below would be asserting about bytes nobody
    // writes. Decoded with the library's own decoder, so a format change there
    // fails here rather than on the chain.
    const decoded = VerificationAuditRecordV1.decodeAnchor(AUDIT_ANCHOR);

    expect(decoded.type).toBe('CCDVAA');
    expect(decoded.version).toBe(1);
    expect(Buffer.from(decoded.hash).toString('hex')).toBe(RECORD_HASH);
  });
});

describe('anchoring a passed age check', () => {
  it('submits the bytes it was handed', async () => {
    const submitter = submitterThat({});
    const anchoring = createAgeAnchoring({
      submitter,
      queue: createSigningQueue(),
      report: () => undefined,
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    expect(submitter.submitted).toEqual([AUDIT_ANCHOR]);
  });

  it('submits bytes the chain will accept, and says what they are', async () => {
    const submitter = submitterThat({});
    const anchoring = createAgeAnchoring({
      submitter,
      queue: createSigningQueue(),
      report: () => undefined,
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    const [sent] = submitter.submitted;
    if (sent === undefined) {
      throw new Error('nothing was submitted');
    }
    const decoded = VerificationAuditRecordV1.decodeAnchor(sent);

    expect(decoded.type).toBe('CCDVAA');
    expect(decoded.version).toBe(1);
    expect(sent.byteLength).toBeLessThan(MAX_REGISTER_DATA_BYTES);
  });

  it('publishes nothing about the holder', async () => {
    const submitter = submitterThat({});
    const anchoring = createAgeAnchoring({
      submitter,
      queue: createSigningQueue(),
      report: () => undefined,
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    const asText = Buffer.from(submitter.submitted[0] ?? new Uint8Array()).toString('latin1');
    expect(asText).not.toContain('dob');
    expect(asText).not.toMatch(/\d{8}/);
    expect(asText).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
  });

  it('names the transaction in the server own output, so an operator can find it', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // Labelled, and carrying the record hash the anchor covers. §4.2 proved
    // this anchor was written correctly and that nobody could find it: the line
    // went out unprefixed and lowercase, well after the page said `passed`.
    expect(said).toEqual([
      `[voxel-guard/server] age audit anchor registered: transaction ${TRANSACTION} carries audit record ${RECORD_HASH}`,
    ]);
  });

  it('reads the hash it reports out of the bytes, not off the caller', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });
    const other = 'a'.repeat(64);

    anchoring.anchor(auditAnchorFor(other));
    await anchoring.drained();

    // Whatever asked for the anchor is not asked what it covers. The bytes the
    // chain now holds are the only source for that.
    expect(said.join(' ')).toContain(other);
    expect(said.join(' ')).not.toContain(RECORD_HASH);
  });

  it('says so when the bytes it anchored are not an audit anchor', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });

    anchoring.anchor(Buffer.from('not an audit anchor at all', 'utf8'));
    await anchoring.drained();

    // Reported as a disagreement about what was registered, separately from the
    // registration itself, and never under a hash it could not read.
    expect(said).toEqual([
      `[voxel-guard/server] age audit anchor registered: transaction ${TRANSACTION}`,
      'the anchored bytes do not read as a version 1 audit anchor',
    ]);
  });

  it('refuses bytes too long to register, without submitting them', async () => {
    const said: string[] = [];
    const submitter = submitterThat({});
    const anchoring = createAgeAnchoring({
      submitter,
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });

    anchoring.anchor(new Uint8Array(MAX_REGISTER_DATA_BYTES + 1));
    await anchoring.drained();

    // Refused before the fee is committed to, rather than rejected by the node
    // after it has been.
    expect(submitter.submitted).toEqual([]);
    expect(said).toEqual(['the audit anchor is too long to register']);
  });
});

describe('writing down an anchor that went out', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'vg-age-anchor-'));
    path = join(directory, '.age-anchors.jsonl');
  });

  afterEach(async () => {
    await chmod(directory, 0o700).catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  });

  const AT = new Date('2026-12-05T11:22:33.000Z');

  it('records the transaction, the hash its bytes carry, and when', async () => {
    const index = createAgeAnchorIndex(path);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index,
      now: () => AT,
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    expect(await index.recent(5)).toEqual({
      outcome: 'ok',
      value: [{ transaction: TRANSACTION, hash: RECORD_HASH, at: AT.toISOString() }],
    });
  });

  it('records the hash off the bytes, not off the caller', async () => {
    const index = createAgeAnchorIndex(path);
    const other = 'b'.repeat(64);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index,
      now: () => AT,
    });

    anchoring.anchor(auditAnchorFor(other));
    await anchoring.drained();

    // The index's whole value is that its hash is the one the chain now holds.
    // Trusting the caller for it would make the index a second claim rather
    // than a way of checking the first.
    expect(await index.recent(5)).toEqual({
      outcome: 'ok',
      value: [{ transaction: TRANSACTION, hash: other, at: AT.toISOString() }],
    });
  });

  it('records nothing when the submission failed', async () => {
    const index = createAgeAnchorIndex(path);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({ throws: true }),
      queue: createSigningQueue(),
      report: () => undefined,
      index,
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // There is no transaction to record.
    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [] });
  });

  it('records nothing when the bytes were too long to register', async () => {
    const index = createAgeAnchorIndex(path);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index,
    });

    anchoring.anchor(new Uint8Array(MAX_REGISTER_DATA_BYTES + 1));
    await anchoring.drained();

    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [] });
  });

  it('records nothing for bytes that are not an audit anchor, and says why', async () => {
    const said: string[] = [];
    const index = createAgeAnchorIndex(path);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
      index,
    });

    anchoring.anchor(Buffer.from('rubbish', 'utf8'));
    await anchoring.drained();

    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [] });
    expect(said).toContain('the anchored bytes do not read as a version 1 audit anchor');
  });

  it('records nothing for a check that did not pass', async () => {
    const index = createAgeAnchorIndex(path);
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index,
    });
    const judge = createAgeJudging({
      checker: checkerAnswering({ outcome: 'rejected', reason: 'no' }),
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    await judge({ transactionRef: { toJSON: () => TRANSACTION } } as never, {} as never);
    await anchoring.drained();

    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [] });
  });

  it('leaves a pass passed when it cannot be written down', async () => {
    const said: string[] = [];
    const submitter = submitterThat({});
    const anchoring = createAgeAnchoring({
      submitter,
      queue: createSigningQueue(),
      report: (message) => said.push(message),
      index: createAgeAnchorIndex(join(directory, 'locked', '.age-anchors.jsonl')),
    });
    await chmod(directory, 0o500);
    const judge = createAgeJudging({
      checker: checkerAnswering(A_PASS),
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );
    await anchoring.drained();

    // The anchor still went out, the pass is still a pass, and the failure to
    // write it down is reported as itself — not as a failure to anchor, which
    // would say the opposite of what happened.
    expect(outcome.outcome).toBe('passed');
    expect(submitter.submitted).toEqual([AUDIT_ANCHOR]);
    expect(said).toContain('the age anchor index could not be written');
    expect(said).not.toContain('the audit anchor could not be submitted');
  });

  it('answers the outcome without waiting for it to be written down', async () => {
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index: {
        recent: () => Promise.resolve({ outcome: 'ok' as const, value: [] }),
        append: async (anchor) => {
          await held;
          return { outcome: 'ok' as const, value: anchor };
        },
      },
    });
    const judge = createAgeJudging({
      checker: checkerAnswering(A_PASS),
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );

    // A player waits for nothing here, as they wait for nothing on the anchor.
    expect(outcome.outcome).toBe('passed');

    release();
    await anchoring.drained();
  });

  it('still reports the anchor when there is nowhere to write it down', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    expect(said).toEqual([
      `[voxel-guard/server] age audit anchor registered: transaction ${TRANSACTION} carries audit record ${RECORD_HASH}`,
    ]);
  });

  it('leaves the record own index and standing alone', async () => {
    const recordPath = join(directory, '.anchors.jsonl');
    const recordIndex = createAnchorIndex(recordPath);
    await recordIndex.append({ seq: 7, hash: 'f'.repeat(64), transaction: '9'.repeat(64) });
    const before = await readFile(recordPath, 'utf8');

    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
      index: createAgeAnchorIndex(path),
      now: () => AT,
    });
    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // Two kinds of anchor, two files, and only one of them is evidence about
    // the record. An age check must not be able to move the record's standing.
    expect(await readFile(recordPath, 'utf8')).toBe(before);
    expect(await recordIndex.latest()).toEqual({
      outcome: 'ok',
      value: { seq: 7, hash: 'f'.repeat(64), transaction: '9'.repeat(64) },
    });
  });
});

describe('what the server says about an audit anchor', () => {
  /** Every line this module can emit, each from the path that emits it. */
  async function linesFrom(options: {
    readonly bytes?: Uint8Array;
    readonly throws?: boolean;
  }): Promise<string[]> {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      // Built rather than spread: `exactOptionalPropertyTypes` makes an
      // explicit `undefined` a different thing from an absent field.
      submitter: submitterThat(options.throws === true ? { throws: true } : {}),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });
    anchoring.anchor(options.bytes ?? AUDIT_ANCHOR);
    await anchoring.drained();
    return said;
  }

  it('cannot have its success mistaken for either failure', async () => {
    const [registered] = await linesFrom({});
    const [notSubmitted] = await linesFrom({ throws: true });
    const [tooLong] = await linesFrom({ bytes: new Uint8Array(MAX_REGISTER_DATA_BYTES + 1) });

    if (registered === undefined || notSubmitted === undefined || tooLong === undefined) {
      throw new Error('a path reported nothing');
    }

    // The whole point of the label: an operator watching the error stream sees
    // which of the three happened without having to know the interval to wait.
    expect(registered).not.toBe(notSubmitted);
    expect(registered).not.toBe(tooLong);
    expect(notSubmitted).not.toBe(tooLong);
    expect(registered).toContain('registered');
    expect(notSubmitted).not.toContain('registered');
    expect(tooLong).not.toContain('registered');
  });

  it('labels the success and leaves the failures as they were', async () => {
    const [registered] = await linesFrom({});

    // Only the success is prefixed. A failure on the error stream reads
    // correctly as a failure already, and changing it would say nothing new.
    expect(registered).toMatch(/^\[voxel-guard\/server] /);
    expect(await linesFrom({ throws: true })).toEqual(['the audit anchor could not be submitted']);
    expect(await linesFrom({ bytes: new Uint8Array(MAX_REGISTER_DATA_BYTES + 1) })).toEqual([
      'the audit anchor is too long to register',
    ]);
  });

  it('says nothing about the holder in any line', async () => {
    const every = [
      ...(await linesFrom({})),
      ...(await linesFrom({ throws: true })),
      ...(await linesFrom({ bytes: new Uint8Array(MAX_REGISTER_DATA_BYTES + 1) })),
      ...(await linesFrom({ bytes: Buffer.from('rubbish', 'utf8') })),
    ].join(' ');

    // The two hashes are the only variable parts, and neither is personal. They
    // are taken out before the address and birthdate checks below, because a
    // 64-character hex hash reads as base58 and would pass for an address.
    const beyondTheHashes = every.split(TRANSACTION).join(' ').split(RECORD_HASH).join(' ');

    expect(every).not.toContain('dob');
    expect(every).not.toMatch(/AttributeInRange|AttributeValue/);
    expect(beyondTheHashes).not.toMatch(/\d{8}/);
    expect(beyondTheHashes).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
  });
});

describe('anchoring never decides an outcome', () => {
  it('leaves a pass passed when the submitter throws', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({ throws: true }),
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });
    const judge = createAgeJudging({
      checker: checkerAnswering(A_PASS),
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    const outcome = await judge(
      // The request is only read for its transaction, which the pass carries.
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );
    await anchoring.drained();

    // Refusing a pass the server verified, because a notarisation did not go
    // out, would be the worse lie of the two.
    expect(outcome.outcome).toBe('passed');
    expect(said).toEqual(['the audit anchor could not be submitted']);
  });

  it('leaves a pass passed when the queue itself throws', async () => {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: () => {
        throw new Error('the queue is broken');
      },
      report: (message) => said.push(message),
    });

    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // A throw before a promise is even returned must not reach the caller
    // either: the caller has already answered a player.
    expect(said).toEqual(['the audit anchor could not be submitted']);
  });

  it('is not waited on by the judgement', async () => {
    let released = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      released = resolve;
    });
    const anchoring = createAgeAnchoring({
      submitter: {
        submit: async (): Promise<string> => {
          await held;
          return TRANSACTION;
        },
        registered: (): Promise<RegisteredData> =>
          Promise.resolve({ state: 'final', data: new Uint8Array() }),
      },
      queue: createSigningQueue(),
      report: () => undefined,
    });
    const judge = createAgeJudging({
      checker: checkerAnswering(A_PASS),
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    // The judgement answers while the anchor is still in flight. A player must
    // not wait for a notarisation.
    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );
    expect(outcome.outcome).toBe('passed');

    released();
    await anchoring.drained();
  });

  it('judges correctly with nothing wired to anchor with', async () => {
    const judge = createAgeJudging({ checker: checkerAnswering(A_PASS), timeoutMs: 1000 });

    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );

    expect(outcome.outcome).toBe('passed');
  });
});

describe('nothing is anchored for a check that did not pass', () => {
  const judgeWith = (
    checked: AgeChecked,
    anchor: (bytes: Uint8Array) => void,
  ): ReturnType<typeof createAgeJudging> =>
    createAgeJudging({
      checker: checkerAnswering(checked),
      timeoutMs: 1000,
      auditAnchoring: anchor,
    });

  it('anchors nothing for a rejected proof', async () => {
    const anchored: Uint8Array[] = [];
    const judge = judgeWith({ outcome: 'rejected', reason: 'no' }, (bytes) => anchored.push(bytes));

    await judge({ transactionRef: { toJSON: () => TRANSACTION } } as never, {} as never);

    expect(anchored).toEqual([]);
  });

  it('anchors nothing for a proof that disclosed a value', async () => {
    const anchored: Uint8Array[] = [];
    const judge = judgeWith(
      {
        outcome: 'checked',
        recordHash: RECORD_HASH,
        auditAnchor: AUDIT_ANCHOR,
        proven: [{ type: 'AttributeValue', attributeTag: 'dob', attributeValue: '19900101' }],
      },
      (bytes) => anchored.push(bytes),
    );

    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );

    // Verified, refused, and nothing notarised: there is nothing here worth a
    // permanent public record.
    expect(outcome.outcome).toBe('failed');
    expect(anchored).toEqual([]);
  });

  it('anchors nothing when no judgement was reached', async () => {
    const anchored: Uint8Array[] = [];
    const judge = createAgeJudging({
      checker: {
        answering: (): Promise<boolean> => Promise.resolve(false),
        check: (): Promise<AgeChecked> => Promise.reject(new Error('never asked')),
      },
      timeoutMs: 1000,
      auditAnchoring: (bytes) => anchored.push(bytes),
    });

    const outcome = await judge(
      { transactionRef: { toJSON: () => TRANSACTION } } as never,
      {} as never,
    );

    expect(outcome.outcome).toBe('unavailable');
    expect(anchored).toEqual([]);
  });
});

describe("the record's own anchoring", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'vg-age-anchor-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('is untouched by an age check being anchored', async () => {
    const path = join(directory, '.anchors.jsonl');
    const index = createAnchorIndex(path);
    await index.append({ seq: 7, hash: 'f'.repeat(64), transaction: '9'.repeat(64) });
    const before = await readFile(path, 'utf8');

    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
    });
    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // Two kinds of anchor now exist and only one of them is evidence about the
    // record. An age check must not be able to move the record's standing.
    expect(await readFile(path, 'utf8')).toBe(before);
    expect(await index.latest()).toEqual({
      outcome: 'ok',
      value: { seq: 7, hash: 'f'.repeat(64), transaction: '9'.repeat(64) },
    });
  });

  it('is left empty by an age check when it was empty before', async () => {
    const index = createAnchorIndex(join(directory, '.anchors.jsonl'));

    const anchoring = createAgeAnchoring({
      submitter: submitterThat({}),
      queue: createSigningQueue(),
      report: () => undefined,
    });
    anchoring.anchor(AUDIT_ANCHOR);
    await anchoring.drained();

    // `null` is a true answer about a file that is not there: nothing anchored,
    // rather than an index that could not be read.
    expect(await index.latest()).toEqual({ outcome: 'ok', value: null });
  });

  it('shares the one queue, so an age anchor and a record anchor never collide', async () => {
    let inside = 0;
    let most = 0;
    const queue = createSigningQueue();
    const submitter: AnchorSubmitter = {
      submit: async (): Promise<string> => {
        inside += 1;
        most = Math.max(most, inside);
        await Promise.resolve();
        inside -= 1;
        return TRANSACTION;
      },
      registered: (): Promise<RegisteredData> =>
        Promise.resolve({ state: 'final', data: new Uint8Array() }),
    };
    const anchoring = createAgeAnchoring({ submitter, queue, report: () => undefined });

    anchoring.anchor(AUDIT_ANCHOR);
    anchoring.anchor(AUDIT_ANCHOR);
    await Promise.all([anchoring.drained(), queue(() => submitter.submit(AUDIT_ANCHOR))]);

    // Two transactions signed at once would be built against the same nonce,
    // and one of them would be rejected.
    expect(most).toBe(1);
  });
});
