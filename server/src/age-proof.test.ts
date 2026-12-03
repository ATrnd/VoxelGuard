import { TransactionHash } from '@concordium/web-sdk';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeSessionRef } from '@voxel-guard/shared-types';
import { describe, expect, it } from 'vitest';

import { ageClaims, ageContext } from './age-claims.js';
import { createAgeRequests } from './age-proof.js';
import type { AnchorSubmitter, RegisteredData } from './anchor.js';
import { MAX_REGISTER_DATA_BYTES } from './anchor-bytes.js';
import { createSigningQueue } from './signing-queue.js';

/** A transaction hash, as the chain would answer one. */
const TRANSACTION = 'a'.repeat(64);

/** The identity providers a test accepts. */
const ISSUERS = [0, 1];

/**
 * A submitter that records what it was handed and answers what it was told to.
 *
 * The real seam, so the deadline and the refusals are exercised rather than
 * stood in for. Nothing here touches a network and nothing is signed.
 */
function submitterThat(options: {
  readonly answers?: readonly RegisteredData[];
  readonly submitThrows?: boolean;
  readonly registeredThrowsFirst?: number;
}): AnchorSubmitter & {
  readonly submitted: Uint8Array[];
  readonly asked: () => number;
} {
  const submitted: Uint8Array[] = [];
  const answers = [...(options.answers ?? [{ state: 'final', data: new Uint8Array() }])];
  let asked = 0;

  return {
    submitted,
    asked: () => asked,
    submit: (data: Uint8Array): Promise<string> => {
      if (options.submitThrows === true) {
        return Promise.reject(new Error('the node said no'));
      }
      submitted.push(data);
      return Promise.resolve(TRANSACTION);
    },
    registered: (): Promise<RegisteredData> => {
      asked += 1;
      if (asked <= (options.registeredThrowsFirst ?? 0)) {
        return Promise.reject(new Error('the node blinked'));
      }
      // The last answer repeats, so "never finalises" needs only one entry.
      const next = answers.length > 1 ? answers.shift() : answers[0];
      return Promise.resolve(next ?? { state: 'waiting' });
    },
  };
}

/** Sessions that count, so a test can name the one it expects. */
function countingSessions(): () => AgeSessionRef {
  let count = 0;
  return (): AgeSessionRef => {
    count += 1;
    return `age-session-${String(count)}` as AgeSessionRef;
  };
}

/** A fixed nonce, so a request's bytes are the same twice. */
function fixedNonce(fill = 9): () => Uint8Array {
  return (): Uint8Array => new Uint8Array(32).fill(fill);
}

function requests(parts: {
  readonly submitter: AnchorSubmitter;
  readonly anchorTimeoutMs?: number;
  readonly newNonce?: () => Uint8Array;
}): ReturnType<typeof createAgeRequests> {
  return createAgeRequests({
    network: 'testnet',
    minimumAge: 18,
    identityProviders: ISSUERS,
    submitter: parts.submitter,
    queue: createSigningQueue(),
    newSession: countingSessions(),
    newNonce: parts.newNonce ?? fixedNonce(),
    anchorTimeoutMs: parts.anchorTimeoutMs ?? 1000,
    // No real sleeping: the deadline is what these tests are about.
    pollMs: 1,
  });
}

describe('beginning an age check', () => {
  it('answers a session and a request once the anchor is final', async () => {
    const begun = await requests({ submitter: submitterThat({}) }).begin();

    expect(begun.outcome).toBe('begun');
    if (begun.outcome !== 'begun') {
      return;
    }
    expect(begun.session).toBe('age-session-1');
    expect(begun.request.transactionRef.toJSON()).toBe(TRANSACTION);
  });

  it('submits the anchor before it hands out a request', async () => {
    const submitter = submitterThat({});
    await requests({ submitter }).begin();

    // The order the wallet depends on: a request whose anchor is not on the
    // chain is one the wallet refuses.
    expect(submitter.submitted).toHaveLength(1);
  });

  it('anchors a request whose hash is the hash of what it hands out', async () => {
    const submitter = submitterThat({});
    const begun = await requests({ submitter, newNonce: fixedNonce(4) }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    const [sent] = submitter.submitted;
    if (sent === undefined) {
      throw new Error('nothing was submitted');
    }
    const decoded = VerificationRequestV1.decodeAnchor(sent);
    const expected = VerificationRequestV1.computeAnchorHash(
      begun.request.context,
      begun.request.subjectClaims,
    );

    // The link between the two halves: what the chain holds commits to exactly
    // the request the wallet will be shown, so neither can be swapped later.
    expect(Buffer.from(decoded.hash).toString('hex')).toBe(Buffer.from(expected).toString('hex'));
  });

  it('anchors bytes the chain will accept, and says so by their type', async () => {
    const submitter = submitterThat({});
    await requests({ submitter }).begin();

    const [sent] = submitter.submitted;
    if (sent === undefined) {
      throw new Error('nothing was submitted');
    }
    const decoded = VerificationRequestV1.decodeAnchor(sent);

    expect(decoded.type).toBe('CCDVRA');
    expect(decoded.version).toBe(1);
    expect(decoded.hash).toHaveLength(32);
  });

  it('anchors bytes well inside what a transaction may carry', async () => {
    const submitter = submitterThat({});
    await requests({ submitter }).begin();

    const [sent] = submitter.submitted;
    expect(sent?.byteLength).toBeLessThan(MAX_REGISTER_DATA_BYTES);
  });

  it('mints a new session for each check begun', async () => {
    const begun = requests({ submitter: submitterThat({}) });
    const first = await begun.begin();
    const second = await begun.begin();

    // One session is one attempt: a retry is a new session, never a second
    // proof against an old one.
    expect(first.outcome === 'begun' && first.session).toBe('age-session-1');
    expect(second.outcome === 'begun' && second.session).toBe('age-session-2');
  });

  it('draws a fresh nonce for each check, so two anchors differ', async () => {
    let count = 0;
    const submitter = submitterThat({});
    const begun = createAgeRequests({
      network: 'testnet',
      minimumAge: 18,
      identityProviders: ISSUERS,
      submitter,
      queue: createSigningQueue(),
      newSession: countingSessions(),
      newNonce: (): Uint8Array => {
        count += 1;
        return new Uint8Array(32).fill(count);
      },
      anchorTimeoutMs: 1000,
      pollMs: 1,
    });

    await begun.begin();
    await begun.begin();

    const [first, second] = submitter.submitted;
    // Without freshness, two checks on the same day for the same claims would
    // be the same anchor, and the chain could not tell them apart.
    expect(Buffer.from(first ?? new Uint8Array()).toString('hex')).not.toBe(
      Buffer.from(second ?? new Uint8Array()).toString('hex'),
    );
  });
});

describe('what an anchor publishes', () => {
  it('names no session, no resource and nothing about the holder', async () => {
    const submitter = submitterThat({});
    const begun = await requests({ submitter }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    const [sent] = submitter.submitted;
    if (sent === undefined) {
      throw new Error('nothing was submitted');
    }
    // Read as bytes, because that is what goes on the chain. Latin-1 rather
    // than UTF-8 so that no byte is lost to a decoding error before it can be
    // looked for.
    const asText = Buffer.from(sent).toString('latin1');

    expect(asText).not.toContain(begun.session);
    expect(asText).not.toContain('age-restricted');
    expect(asText).not.toContain('dob');
    expect(asText).not.toContain('did:ccd');
    // And nothing shaped like a base58 account address.
    expect(asText).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
  });

  it('carries the session inside the request it commits to, and not in the clear', async () => {
    const submitter = submitterThat({});
    const begun = await requests({ submitter }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    // The distinction worth keeping straight: the request *does* name the
    // session — that is what stops a proof answering one check being submitted
    // against another — and the anchor commits to it only as a hash. A hash
    // commits to a value without publishing it, and a chain is permanent.
    const request = JSON.stringify(begun.request.toJSON());
    expect(request).toContain(begun.session);

    const [sent] = submitter.submitted;
    expect(Buffer.from(sent ?? new Uint8Array()).toString('latin1')).not.toContain(begun.session);
  });

  it('is the same sixty-odd bytes whatever the session is called', async () => {
    const submitter = submitterThat({});
    const begun = requests({ submitter });
    await begun.begin();
    await begun.begin();

    const [first, second] = submitter.submitted;
    // Two different sessions, two anchors of identical length: the bytes are a
    // type, a version and a hash, so nothing variable-length leaks into them.
    expect(first?.byteLength).toBe(second?.byteLength);
  });
});

describe('when an age check cannot be begun', () => {
  it('refuses when the anchor cannot be submitted, handing out no session', async () => {
    const begun = await requests({ submitter: submitterThat({ submitThrows: true }) }).begin();

    expect(begun).toEqual({
      outcome: 'refused',
      reason: 'the request anchor could not be submitted',
    });
    // No session in a refusal: there is no request to put to a wallet, so
    // there is nothing for a session to name.
    expect('session' in begun).toBe(false);
  });

  it('refuses when the anchor never finalises', async () => {
    const begun = await requests({
      submitter: submitterThat({ answers: [{ state: 'waiting' }] }),
      anchorTimeoutMs: 20,
    }).begin();

    expect(begun).toEqual({
      outcome: 'refused',
      reason: 'the request anchor did not finalise in time',
    });
  });

  it('hands out nothing while the anchor is accepted but not yet final', async () => {
    const submitter = submitterThat({ answers: [{ state: 'waiting' }] });
    const begun = await requests({ submitter, anchorTimeoutMs: 20 }).begin();

    // Submitted, asked about, and still no request — because a request whose
    // anchor is not final is one the wallet will refuse.
    expect(submitter.submitted).toHaveLength(1);
    expect(submitter.asked()).toBeGreaterThan(0);
    expect(begun.outcome).toBe('refused');
  });

  it('refuses when the transaction turns out not to be a data registration', async () => {
    const begun = await requests({
      submitter: submitterThat({ answers: [{ state: 'final-not-data' }] }),
    }).begin();

    expect(begun).toEqual({
      outcome: 'refused',
      reason: 'the request anchor transaction is not a data registration',
    });
  });

  it('keeps waiting through a node that blinks', async () => {
    const begun = await requests({
      submitter: submitterThat({
        registeredThrowsFirst: 3,
        answers: [{ state: 'final', data: new Uint8Array() }],
      }),
      anchorTimeoutMs: 1000,
    }).begin();

    // The anchor is already submitted and already paid for; a node that fails
    // to answer once must not throw it away.
    expect(begun.outcome).toBe('begun');
  });

  it('gives up rather than waiting for ever on a node that always throws', async () => {
    const begun = await requests({
      submitter: submitterThat({ registeredThrowsFirst: Number.MAX_SAFE_INTEGER }),
      anchorTimeoutMs: 20,
    }).begin();

    expect(begun).toEqual({
      outcome: 'refused',
      reason: 'the request anchor did not finalise in time',
    });
  });

  it('never answers a request without a finalised anchor, on any failing path', async () => {
    const failing = [
      submitterThat({ submitThrows: true }),
      submitterThat({ answers: [{ state: 'waiting' }] }),
      submitterThat({ answers: [{ state: 'final-not-data' }] }),
    ];

    for (const submitter of failing) {
      const begun = await requests({ submitter, anchorTimeoutMs: 20 }).begin();
      expect(begun.outcome).toBe('refused');
      expect('request' in begun).toBe(false);
    }
  });
});

describe('the signing queue', () => {
  it('holds the queue for submitting and releases it before the wait', async () => {
    const order: string[] = [];
    const queue = createSigningQueue();
    const submitter: AnchorSubmitter = {
      submit: (): Promise<string> => {
        order.push('submitted');
        return Promise.resolve(TRANSACTION);
      },
      registered: (): Promise<RegisteredData> => {
        order.push('asked');
        return Promise.resolve({ state: 'final', data: new Uint8Array() });
      },
    };

    const begun = createAgeRequests({
      network: 'testnet',
      minimumAge: 18,
      identityProviders: ISSUERS,
      submitter,
      queue,
      newSession: countingSessions(),
      newNonce: fixedNonce(),
      anchorTimeoutMs: 1000,
      pollMs: 1,
    });

    // Something else wanting the queue gets it while the anchor is still being
    // waited on — which is the whole reason the queue is released early. A
    // payment must never wait on an age check's finalisation.
    const begin = begun.begin();
    await Promise.resolve();
    await queue(() => {
      order.push('something else signed');
      return Promise.resolve();
    });
    await begin;

    expect(order.indexOf('submitted')).toBeLessThan(order.indexOf('something else signed'));
    expect(order).toContain('asked');
  });

  it('does not let two checks be submitted at once', async () => {
    let inside = 0;
    let most = 0;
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

    const begun = createAgeRequests({
      network: 'testnet',
      minimumAge: 18,
      identityProviders: ISSUERS,
      submitter,
      queue: createSigningQueue(),
      newSession: countingSessions(),
      newNonce: fixedNonce(),
      anchorTimeoutMs: 1000,
      pollMs: 1,
    });

    await Promise.all([begun.begin(), begun.begin()]);

    // Two transactions signed at once would be built against the same nonce and
    // one would be rejected.
    expect(most).toBe(1);
  });
});

describe('the request that goes to the wallet', () => {
  it('names the anchor transaction, so the wallet can check it', async () => {
    const begun = await requests({ submitter: submitterThat({}) }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    expect(begun.request.transactionRef).toEqual(TransactionHash.fromHexString(TRANSACTION));
  });

  it('carries the claims that were anchored, unchanged', async () => {
    const begun = await requests({ submitter: submitterThat({}), newNonce: fixedNonce(3) }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    const expected = ageClaims('testnet', 18, ISSUERS);
    expect(JSON.stringify(begun.request.subjectClaims)).toBe(JSON.stringify(expected));
  });

  it('carries the context that was anchored, unchanged', async () => {
    const nonce = new Uint8Array(32).fill(3);
    const begun = await requests({
      submitter: submitterThat({}),
      newNonce: (): Uint8Array => nonce,
    }).begin();
    if (begun.outcome !== 'begun') {
      throw new Error('the check should have begun');
    }

    const expected = ageContext('age-session-1' as AgeSessionRef, nonce, 18);
    expect(JSON.stringify(begun.request.context)).toBe(JSON.stringify(expected));
  });
});
