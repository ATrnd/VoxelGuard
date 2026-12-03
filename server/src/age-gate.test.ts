import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { TransactionHash } from '@concordium/web-sdk';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, AgeSessionRef } from '@voxel-guard/shared-types';
import { describe, expect, it } from 'vitest';

import { createAgeAnchoring } from './age-anchoring.js';
import { ageClaims, ageContext } from './age-claims.js';
import { createAgeGate, type AgeGate } from './age-gate.js';
import { createAgeJudging, type AgeChecked, type AgeChecker } from './age-proof.js';
import { createCountingAgeSessionRefs } from './age-session-ref.js';
import type { AnchorSubmitter, RegisteredData } from './anchor.js';
import { createSigningQueue } from './signing-queue.js';

const SRC = fileURLToPath(new URL('.', import.meta.url));

const TRANSACTION = 'a'.repeat(64);
const RECORD_HASH = 'b'.repeat(64);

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

/** A request, as §3 would have built one for a session. */
function requestFor(session: AgeSessionRef): VerificationRequestV1.Type {
  return VerificationRequestV1.create(
    ageContext(session, new Uint8Array(32).fill(1), 18),
    ageClaims('testnet', 18, [0]),
    TransactionHash.fromHexString(TRANSACTION),
  );
}

function gate(maxInFlight?: number): AgeGate {
  // Spread rather than passed as `undefined`: `exactOptionalPropertyTypes` is
  // on, and an explicit `undefined` is not the same as an absent field.
  return createAgeGate({
    newSession: createCountingAgeSessionRefs(),
    ...(maxInFlight === undefined ? {} : { maxInFlight }),
  });
}

/** A session begun, as the route will do it. */
function begun(subject: AgeGate): AgeSessionRef {
  const session = subject.mint();
  subject.began(session, requestFor(session));
  return session;
}

describe('a proof answering a request the server did not issue', () => {
  it('has nothing to be judged against, and is unknown to the gate', () => {
    const subject = gate();

    // The carried-over §4.5 case. Judging is handed a request, so without the
    // gate remembering which request a session was begun with there is nothing
    // to check a presentation against but its own say-so.
    expect(subject.lookup('age-session-1' as AgeSessionRef)).toEqual({ found: 'unknown' });
  });

  it('cannot be judged into existence', () => {
    const subject = gate();

    // Recording a judgement for a session nobody began is refused rather than
    // silently creating one — which would be a caller inventing a session.
    expect(subject.judged('age-session-1' as AgeSessionRef, PASSED)).toBe('unknown');
    expect(subject.state('age-session-1' as AgeSessionRef)).toBe('locked');
  });

  it('is answered the same way as a session that has proved nothing', () => {
    const subject = gate();
    const session = begun(subject);

    // Identical answers, so a caller watching this cannot learn which
    // references exist by seeing which ones produce something different.
    expect(subject.state(session)).toBe(subject.state('never-minted' as AgeSessionRef));
  });

  it('remembers the request a session was begun with, so a proof has a target', () => {
    const subject = gate();
    const session = begun(subject);
    const found = subject.lookup(session);

    expect(found.found).toBe('awaiting');
    if (found.found !== 'awaiting') {
      return;
    }
    // The request the gate hands back is the one the session was begun with,
    // naming that session — not one a caller supplied.
    expect(JSON.stringify(found.request.toJSON())).toContain(session);
  });

  it('does not accept another session request against this session', () => {
    const subject = gate();
    const first = begun(subject);
    const second = begun(subject);
    const found = subject.lookup(first);

    if (found.found !== 'awaiting') {
      throw new Error('the first session should be awaiting');
    }
    expect(JSON.stringify(found.request.toJSON())).not.toContain(second);
  });
});

describe('what a locked feature is', () => {
  it('is locked for a session that has proved nothing', () => {
    const subject = gate();

    expect(subject.state(begun(subject))).toBe('locked');
  });

  it('is unlocked for a session whose proof passed', () => {
    const subject = gate();
    const session = begun(subject);

    expect(subject.judged(session, PASSED)).toBe('recorded');
    expect(subject.state(session)).toBe('unlocked');
  });

  it('is locked for a session whose proof failed', () => {
    const subject = gate();
    const session = begun(subject);
    subject.judged(session, FAILED);

    expect(subject.state(session)).toBe('locked');
  });

  it('is locked when no judgement was reached, which is not a failure to meet the age', () => {
    const subject = gate();
    const session = begun(subject);
    subject.judged(session, UNAVAILABLE);

    // Locked, but the gate still holds the distinction — so a route can tell a
    // player to try again rather than that they are too young.
    expect(subject.state(session)).toBe('locked');
    expect(subject.lookup(session)).toEqual({ found: 'judged', outcome: UNAVAILABLE });
  });

  it('is locked for a reference the gate never minted', () => {
    expect(gate().state('age-20261203-zzzzzzzzzz' as AgeSessionRef)).toBe('locked');
  });

  it('starts locked with nothing needed to put it there', () => {
    // The default, not a state anybody sets. A gate that had to be told to
    // lock could be left unlocked by a path that forgot.
    expect(gate().state('anything' as AgeSessionRef)).toBe('locked');
  });
});

describe('an unlock cannot be claimed, only earned', () => {
  it('does not unlock on an assertion that a proof passed', () => {
    const subject = gate();
    const session = begun(subject);

    // A caller asserting a pass changes nothing: the only way into the map is
    // a judgement the server recorded itself.
    expect(subject.state(session)).toBe('locked');
  });

  it('does not let one session hold another session pass', () => {
    const subject = gate();
    const passed = begun(subject);
    const other = begun(subject);
    subject.judged(passed, PASSED);

    expect(subject.state(passed)).toBe('unlocked');
    expect(subject.state(other)).toBe('locked');
  });
});

describe('a session is judged once', () => {
  it('refuses a second judgement and keeps the first', () => {
    const subject = gate();
    const session = begun(subject);
    subject.judged(session, FAILED);

    expect(subject.judged(session, PASSED)).toBe('already-judged');
    expect(subject.state(session)).toBe('locked');
  });

  it('cannot have a pass undone by a failing proof', () => {
    const subject = gate();
    const session = begun(subject);
    subject.judged(session, PASSED);

    expect(subject.judged(session, FAILED)).toBe('already-judged');
    expect(subject.state(session)).toBe('unlocked');
  });

  it('cannot have a failure overwritten by another try', () => {
    const subject = gate();
    const session = begun(subject);
    subject.judged(session, FAILED);
    subject.judged(session, PASSED);

    expect(subject.lookup(session)).toEqual({ found: 'judged', outcome: FAILED });
  });

  it('lets a retry be a new session, which is what an attempt is', () => {
    const subject = gate();
    const first = begun(subject);
    subject.judged(first, FAILED);

    const second = begun(subject);
    expect(subject.judged(second, PASSED)).toBe('recorded');
    // The failed session stays failed and stays locked: an attempt is a
    // request, and a request is anchored once.
    expect(subject.state(first)).toBe('locked');
    expect(subject.state(second)).toBe('unlocked');
  });
});

describe('the cap on checks in flight', () => {
  it('has room on a fresh gate', () => {
    expect(gate(2).roomToBegin()).toBe(true);
  });

  it('has no room once the cap is reached', () => {
    const subject = gate(2);
    begun(subject);
    begun(subject);

    expect(subject.inFlight()).toBe(2);
    expect(subject.roomToBegin()).toBe(false);
  });

  it('frees room when one is judged', () => {
    const subject = gate(2);
    const first = begun(subject);
    begun(subject);
    subject.judged(first, FAILED);

    // A judged check is no longer in flight, whatever its outcome — the cap is
    // about fees already committed to, not about passes.
    expect(subject.inFlight()).toBe(1);
    expect(subject.roomToBegin()).toBe(true);
  });

  it('counts only unjudged checks, so a busy history does not close the gate', () => {
    const subject = gate(2);
    for (let index = 0; index < 10; index += 1) {
      subject.judged(begun(subject), PASSED);
    }

    expect(subject.inFlight()).toBe(0);
    expect(subject.roomToBegin()).toBe(true);
  });

  it('does not cap by default, because the cap is a configured number', () => {
    const subject = gate();
    for (let index = 0; index < 50; index += 1) {
      begun(subject);
    }

    expect(subject.roomToBegin()).toBe(true);
  });
});

describe('an unlock is never written down', () => {
  it('is gone when a gate is built again, as a restart would', () => {
    const first = gate();
    const session = first.mint();
    first.began(session, requestFor(session));
    first.judged(session, PASSED);
    expect(first.state(session)).toBe('unlocked');

    // A restarted server reports every session locked, including one that had
    // passed. The safe direction to fail in.
    const second = createAgeGate({ newSession: createCountingAgeSessionRefs() });
    expect(second.state(session)).toBe('locked');
    expect(second.lookup(session)).toEqual({ found: 'unknown' });
  });

  it('touches no file, so nothing persists it by accident', async () => {
    const source = await readFile(`${SRC}age-gate.ts`, 'utf8');
    const code = source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');

    // The assertion that makes the note at the top of the module true rather
    // than merely stated: no file handling at all, so there is no path by
    // which an unlock could be written down — and the gate is not quietly
    // reaching for the record either.
    expect(code).not.toContain('node:fs');
    expect(code).not.toContain('writeFile');
    expect(code).not.toContain('appendFile');
    expect(code).not.toContain('./log.js');
  });
});

describe('an audit anchor that fails leaves the session unlocked', () => {
  /** The §5 half that had no gate to assert against until now. */
  async function unlockedDespite(anchorSubmitter: AnchorSubmitter): Promise<{
    readonly state: string;
    readonly said: readonly string[];
  }> {
    const said: string[] = [];
    const anchoring = createAgeAnchoring({
      submitter: anchorSubmitter,
      queue: createSigningQueue(),
      report: (message) => said.push(message),
    });
    const checker: AgeChecker = {
      answering: (): Promise<boolean> => Promise.resolve(true),
      check: (): Promise<AgeChecked> =>
        Promise.resolve({
          outcome: 'checked',
          recordHash: RECORD_HASH,
          auditAnchor: new Uint8Array([1, 2, 3]),
          proven: [
            { type: 'AttributeInRange', attributeTag: 'dob', lower: '18000101', upper: '20081204' },
          ],
        }),
    };
    const judge = createAgeJudging({
      checker,
      timeoutMs: 1000,
      auditAnchoring: anchoring.anchor,
    });

    const subject = gate();
    const session = begun(subject);
    const found = subject.lookup(session);
    if (found.found !== 'awaiting') {
      throw new Error('the session should be awaiting');
    }

    const outcome = await judge(found.request, {} as never);
    expect(subject.judged(session, outcome)).toBe('recorded');
    await anchoring.drained();

    return { state: subject.state(session), said };
  }

  it('stays unlocked when the submitter rejects', async () => {
    const { state, said } = await unlockedDespite({
      submit: () => Promise.reject(new Error('the node said no')),
      registered: (): Promise<RegisteredData> => Promise.resolve({ state: 'waiting' }),
    });

    // The player proved their age. A notarisation that did not go out is the
    // server's problem, not theirs.
    expect(state).toBe('unlocked');
    expect(said).toEqual(['the audit anchor could not be submitted']);
  });

  it('stays unlocked when the submitter throws outright', async () => {
    const { state, said } = await unlockedDespite({
      submit: () => {
        throw new Error('the submitter is broken');
      },
      registered: (): Promise<RegisteredData> => Promise.resolve({ state: 'waiting' }),
    });

    expect(state).toBe('unlocked');
    expect(said).toEqual(['the audit anchor could not be submitted']);
  });

  it('stays unlocked when nothing is wired to anchor with at all', async () => {
    const checker: AgeChecker = {
      answering: (): Promise<boolean> => Promise.resolve(true),
      check: (): Promise<AgeChecked> =>
        Promise.resolve({
          outcome: 'checked',
          recordHash: RECORD_HASH,
          auditAnchor: new Uint8Array([1, 2, 3]),
          proven: [
            { type: 'AttributeInRange', attributeTag: 'dob', lower: '18000101', upper: '20081204' },
          ],
        }),
    };
    const judge = createAgeJudging({ checker, timeoutMs: 1000 });

    const subject = gate();
    const session = begun(subject);
    const found = subject.lookup(session);
    if (found.found !== 'awaiting') {
      throw new Error('the session should be awaiting');
    }

    subject.judged(session, await judge(found.request, {} as never));

    expect(subject.state(session)).toBe('unlocked');
  });
});
