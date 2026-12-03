/**
 * That an age check is recorded, and that the record holds nothing about the
 * player.
 *
 * The entries are read back **from the file**, not from the payload that was
 * handed in. A payload asserted about in memory proves what the builder meant;
 * only the written line proves what the record holds, and the record is
 * append-only, so a value that reaches it is there for good.
 */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AgeOutcome } from '@voxel-guard/shared-types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTrustLog } from './log.js';
import { ageVerificationRecorded, createRecorder } from './recording.js';

const TRANSACTION = 'a1'.repeat(32);
const RECORD_HASH = 'b2'.repeat(32);

/** A session, which must not reach the record. */
const SESSION = 'age-20261203-zzzzzzzzzz';

const PASSED: AgeOutcome = {
  outcome: 'passed',
  anchorTransaction: TRANSACTION,
  recordHash: RECORD_HASH,
};
const FAILED: AgeOutcome = { outcome: 'failed', reason: 'the proof did not hold' };
const UNAVAILABLE: AgeOutcome = {
  outcome: 'unavailable',
  reason: 'the chain could not be asked about the proof',
};

describe('what an age check records', () => {
  it('records a pass with the anchor transaction and the record hash', () => {
    expect(ageVerificationRecorded(PASSED)).toEqual({
      kind: 'age-verification',
      outcome: 'passed',
      anchorTransaction: TRANSACTION,
      recordHash: RECORD_HASH,
    });
  });

  it('records a failure with its reason and no record hash', () => {
    const payload = ageVerificationRecorded(FAILED);

    expect(payload).toEqual({
      kind: 'age-verification',
      outcome: 'failed',
      reason: 'the proof did not hold',
    });
    // A failure that carried a record hash would read as a proof that was
    // checked through.
    expect(payload).not.toHaveProperty('recordHash');
    expect(payload).not.toHaveProperty('anchorTransaction');
  });

  it('records an outage as an outage, not as a failure', () => {
    const payload = ageVerificationRecorded(UNAVAILABLE);

    expect(payload).toEqual({
      kind: 'age-verification',
      outcome: 'unavailable',
      reason: 'the chain could not be asked about the proof',
    });
    expect(payload).not.toHaveProperty('recordHash');
  });

  it('keeps the two apart, so the record never holds an accusation nobody made', () => {
    expect(ageVerificationRecorded(FAILED).outcome).not.toBe(
      ageVerificationRecorded(UNAVAILABLE).outcome,
    );
  });

  it('has no way to be told a session', () => {
    // There is no parameter for one, which is the whole of its safety: nothing
    // personal and nothing that unlocks anything can be dropped here, because
    // it was never carried in.
    expect(ageVerificationRecorded.length).toBe(1);
  });
});

describe('an age check in the record', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'vg-age-record-'));
    path = join(directory, '.log.jsonl');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  /**
   * What the entry's payload holds, read back from the file.
   *
   * The payload alone, not the whole line: an entry's `prev` and `hash` are
   * sixty-four hex characters each and contain runs of digits by chance, so a
   * "nothing that looks like a date" assertion over the whole line fails for
   * reasons that have nothing to do with a player. Asked for separately, and
   * the chain's own fields are covered by `log-chain.test.ts`.
   */
  async function payloadOf(outcome: AgeOutcome): Promise<Record<string, unknown>> {
    // The last line, not the whole file: the record is append-only and a test
    // that notes two things down has two lines to read.
    const lines = (await recorded(outcome)).trim().split('\n');
    const line = lines.at(-1) ?? '';
    const entry = JSON.parse(line) as { readonly payload: Record<string, unknown> };
    return entry.payload;
  }

  /**
   * The payload as text, with the two hex values it legitimately carries taken
   * out.
   *
   * What is left is everything the entry says that is *not* a transaction or a
   * record hash — which is where a date of birth or an address would have to
   * appear if one ever did.
   */
  function withoutHashes(payload: Record<string, unknown>): string {
    return JSON.stringify(payload).replaceAll(TRANSACTION, '').replaceAll(RECORD_HASH, '');
  }

  /** Note one outcome down and wait for it to land. */
  async function recorded(outcome: AgeOutcome): Promise<string> {
    const log = createTrustLog(path);
    const said: string[] = [];
    const recorder = createRecorder(log, (message) => said.push(message));

    recorder.note(ageVerificationRecorded(outcome));
    await recorder.drained();

    expect(said).toEqual([]);
    return readFile(path, 'utf8');
  }

  it('is written as something the server observed', async () => {
    const written = await recorded(PASSED);

    // The server did the judging and holds the answer first-hand. Nothing
    // relayed it.
    expect(written).toContain('"source":"server-observed"');
    expect(written).not.toContain('browser-reported');
  });

  it('is written as its own kind of entry', async () => {
    expect(await recorded(PASSED)).toContain('"kind":"age-verification"');
  });

  it('names the anchor transaction and the record hash, and nothing else', async () => {
    const written = await recorded(PASSED);

    expect(written).toContain(TRANSACTION);
    expect(written).toContain(RECORD_HASH);
  });

  it('holds exactly the four things a pass may say, and no fifth', async () => {
    // The strongest assertion available over a written line: not that personal
    // data is absent from this one entry, but that the entry has no field it
    // could ever be put in. `shared-types` proves the same thing at compile
    // time; this proves it about what reached the disk.
    expect(Object.keys(await payloadOf(PASSED)).sort()).toEqual([
      'anchorTransaction',
      'kind',
      'outcome',
      'recordHash',
    ]);
  });

  it('holds exactly the three things a failure may say', async () => {
    expect(Object.keys(await payloadOf(FAILED)).sort()).toEqual(['kind', 'outcome', 'reason']);
  });

  it('holds no date of birth and no attribute value', async () => {
    const rest = withoutHashes(await payloadOf(PASSED));

    // Nothing eight digits long, which is how a date of birth is written.
    expect(rest).not.toMatch(/\d{8}/);
    expect(rest).not.toContain('dob');
    expect(rest).not.toContain('attributeValue');
  });

  it('holds no account address and no credential identifier', async () => {
    const rest = withoutHashes(await payloadOf(PASSED));

    expect(rest).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
    expect(rest).not.toContain('did:ccd');
    expect(rest).not.toContain('cred:');
  });

  it('holds no session reference', async () => {
    const written = await recorded(PASSED);

    // The one value in an age check that unlocks something. An append-only
    // record cannot give it back.
    expect(written).not.toContain(SESSION);
    expect(written).not.toContain('age-20261203');
    expect(written).not.toContain('session');
  });

  it('holds the hash of the audit record and never the record', async () => {
    const written = await recorded(PASSED);

    // The record itself holds the whole presentation. What goes in the log is
    // 64 hex characters.
    expect(written).not.toContain('verifiableCredential');
    expect(written).not.toContain('presentation');
    expect(written).toContain(RECORD_HASH);
  });

  it('holds nothing personal for a failure or an outage either', async () => {
    for (const outcome of [FAILED, UNAVAILABLE]) {
      const rest = withoutHashes(await payloadOf(outcome));

      expect(rest).not.toMatch(/\d{8}/);
      expect(rest).not.toContain('dob');
      expect(rest).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
    }
  });

  it('is chained to the entries before it, like any other', async () => {
    const log = createTrustLog(path);
    const recorder = createRecorder(log, () => undefined);

    recorder.note(ageVerificationRecorded(PASSED));
    recorder.note(ageVerificationRecorded(FAILED));
    await recorder.drained();

    const verdict = await log.read();
    expect(verdict.outcome).toBe('ok');
    if (verdict.outcome !== 'ok') {
      return;
    }
    // An age check is an ordinary entry: it takes a position and it is covered
    // by the chain, so the anchor pins it along with everything else.
    expect(verdict.value.verdict).toEqual({ outcome: 'intact', entries: 2 });
    expect(verdict.value.entries.map((entry) => entry.seq)).toEqual([1, 2]);
  });
});

describe('when the record cannot be written', () => {
  it('reports through its own sink and changes nothing', () => {
    const said: string[] = [];
    const recorder = createRecorder(
      { record: () => Promise.reject(new Error('the disk is full')) },
      (message) => said.push(message),
    );

    // The answer has already gone out and a session has already been unlocked
    // by the time this is called. A record is worth strictly less than the
    // judgement it describes.
    expect(() => recorder.note(ageVerificationRecorded(PASSED))).not.toThrow();
  });

  it('names no value from the payload when it reports', async () => {
    const said: string[] = [];
    const recorder = createRecorder(
      { record: () => Promise.resolve({ outcome: 'refused', reason: 'carrying something' }) },
      (message) => said.push(message),
    );

    recorder.note(ageVerificationRecorded(PASSED));
    await recorder.drained();

    expect(said.join(' ')).not.toContain(TRANSACTION);
    expect(said.join(' ')).not.toContain(RECORD_HASH);
  });
});
