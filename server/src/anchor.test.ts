/**
 * Writing an anchor, against a stand-in chain.
 *
 * **Nothing here signs or submits anything.** `AnchorSubmitter` is the seam, so
 * the deadline, a read-back that differs and a submit that throws are all
 * exercised for real without a key, a node or a testnet.
 */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Anchor, LogPayload } from '@voxel-guard/shared-types';

import { factsFrom } from './anchor-bytes.js';
import { createAnchorIndex } from './anchor-index.js';
import { createAnchorWriter, type AnchorSubmitter, type RegisteredData } from './anchor.js';
import { createTrustLog } from './log.js';
import { createSigningQueue, type SigningQueue } from './signing-queue.js';

let directory: string;
let logPath: string;
let indexPath: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'voxel-guard-anchor-'));
  logPath = join(directory, '.log.jsonl');
  indexPath = join(directory, '.anchors.jsonl');
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

function verification(token: string): LogPayload {
  return {
    kind: 'verification',
    claimedToken: token,
    outcome: 'passed',
    checks: [{ name: 'on_chain_agent_found', passed: true }],
  };
}

/** A record holding `count` entries. */
async function recordOf(count: number): Promise<ReturnType<typeof createTrustLog>> {
  const log = createTrustLog(logPath);
  for (let n = 1; n <= count; n += 1) {
    const outcome = await log.record(verification(`token-${String(n)}`));
    if (outcome.outcome !== 'ok') {
      throw new Error(`the test could not record: ${outcome.outcome}`);
    }
  }
  return log;
}

/**
 * A chain that accepts what it is given and hands it straight back.
 *
 * `finalizeAfter` is how many asks it answers as waiting before it answers as
 * final, so a test can hold a transaction unfinalised for as long as it likes.
 */
function chainThatKeeps(
  options: {
    readonly transaction?: string;
    readonly finalizeAfter?: number;
    readonly handsBack?: (sent: Uint8Array) => RegisteredData;
    readonly onSubmit?: () => Promise<void>;
  } = {},
): AnchorSubmitter & { readonly submitted: () => readonly Uint8Array[] } {
  const transaction = options.transaction ?? 'd'.repeat(64);
  const finalizeAfter = options.finalizeAfter ?? 0;
  const submissions: Uint8Array[] = [];
  let asks = 0;

  return {
    submitted: () => submissions,
    submit: async (data) => {
      await options.onSubmit?.();
      submissions.push(data);
      return transaction;
    },
    registered: () => {
      asks += 1;
      if (asks <= finalizeAfter) {
        return Promise.resolve<RegisteredData>({ state: 'waiting' });
      }
      const sent = submissions.at(-1) ?? new Uint8Array();
      return Promise.resolve(options.handsBack?.(sent) ?? { state: 'final', data: sent });
    },
  };
}

function writerOver(
  log: Pick<ReturnType<typeof createTrustLog>, 'head'>,
  submitter: AnchorSubmitter,
  options: {
    readonly queue?: SigningQueue;
    readonly finalizationTimeoutMs?: number;
    readonly indexAt?: string;
  } = {},
): ReturnType<typeof createAnchorWriter> {
  return createAnchorWriter({
    log,
    index: createAnchorIndex(options.indexAt ?? indexPath),
    submitter,
    queue: options.queue ?? createSigningQueue(),
    finalizationTimeoutMs: options.finalizationTimeoutMs ?? 1000,
    // So a test never sleeps for a second.
    pollMs: 1,
  });
}

async function indexLines(): Promise<readonly Anchor[]> {
  const text = await readFile(indexPath, 'utf8').catch(() => '');
  return text
    .trim()
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Anchor);
}

describe('anchoring a record', () => {
  it('registers the head, confirms it, and indexes it', async () => {
    const log = await recordOf(3);
    const head = await log.head();
    const submitter = chainThatKeeps();

    const writing = await writerOver(log, submitter).write();

    expect(writing).toEqual({
      outcome: 'anchored',
      anchor: {
        seq: 3,
        hash: head.outcome === 'ok' ? head.value.hash : 'unread',
        transaction: 'd'.repeat(64),
      },
    });
    expect(await indexLines()).toHaveLength(1);
  });

  it('registers the position and hash the record actually holds', async () => {
    const log = await recordOf(5);
    const head = await log.head();
    const submitter = chainThatKeeps();

    await writerOver(log, submitter).write();

    const sent = submitter.submitted()[0] ?? new Uint8Array();
    expect(factsFrom(sent)).toEqual({
      outcome: 'ok',
      value: {
        version: 1,
        seq: 5,
        hash: head.outcome === 'ok' ? head.value.hash : 'unread',
        previous: null,
      },
    });
  });

  it('waits out an unfinalised transaction rather than indexing it early', async () => {
    const log = await recordOf(2);
    const submitter = chainThatKeeps({ finalizeAfter: 3 });

    expect((await writerOver(log, submitter).write()).outcome).toBe('anchored');
    expect(await indexLines()).toHaveLength(1);
  });

  it('names the previous anchor, so the anchors chain on chain', async () => {
    const log = await recordOf(2);
    await writerOver(log, chainThatKeeps({ transaction: 'a'.repeat(64) })).write();

    await log.record(verification('later'));
    const second = chainThatKeeps({ transaction: 'b'.repeat(64) });
    await writerOver(log, second).write();

    const sent = second.submitted()[0] ?? new Uint8Array();
    expect(factsFrom(sent)).toMatchObject({
      outcome: 'ok',
      value: { seq: 3, previous: 'a'.repeat(64) },
    });
  });

  it('anchors nothing for an empty record, and says so without failing', async () => {
    const log = createTrustLog(logPath);
    const submitter = chainThatKeeps();

    expect(await writerOver(log, submitter).write()).toEqual({ outcome: 'nothing-to-anchor' });
    expect(submitter.submitted()).toHaveLength(0);
    expect(await indexLines()).toHaveLength(0);
  });
});

describe('an anchor that does not go through', () => {
  const unchanged = async (): Promise<void> => {
    expect(await indexLines()).toHaveLength(0);
  };

  it('gives up at the deadline, and indexes nothing', async () => {
    const log = await recordOf(2);
    // Never finalises, whatever it is asked.
    const submitter = chainThatKeeps({ finalizeAfter: Number.MAX_SAFE_INTEGER });

    expect(await writerOver(log, submitter, { finalizationTimeoutMs: 30 }).write()).toEqual({
      outcome: 'failed',
      reason: 'the anchor did not finalise in time',
    });
    await unchanged();
  });

  it('refuses bytes that read back different, and indexes nothing', async () => {
    const log = await recordOf(2);
    const submitter = chainThatKeeps({
      handsBack: () => ({ state: 'final', data: new TextEncoder().encode('something else') }),
    });

    expect(await writerOver(log, submitter).write()).toEqual({
      outcome: 'failed',
      reason: 'the registered bytes are not the bytes that were sent',
    });
    await unchanged();
  });

  it('notices bytes that differ by one byte', async () => {
    // The comparison is byte-for-byte because a near miss is still not the
    // anchor that was sent.
    const log = await recordOf(2);
    const submitter = chainThatKeeps({
      handsBack: (sent) => {
        const bent = Uint8Array.from(sent);
        bent[bent.length - 2] = (bent[bent.length - 2] ?? 0) ^ 0x01;
        return { state: 'final', data: bent };
      },
    });

    expect(await writerOver(log, submitter).write()).toMatchObject({ outcome: 'failed' });
    await unchanged();
  });

  it('refuses a transaction that finalised as something other than data', async () => {
    const log = await recordOf(2);
    const submitter = chainThatKeeps({ handsBack: () => ({ state: 'final-not-data' }) });

    expect(await writerOver(log, submitter).write()).toEqual({
      outcome: 'failed',
      reason: 'the registered bytes are not the bytes that were sent',
    });
    await unchanged();
  });

  it('reports a submit that throws, and indexes nothing', async () => {
    const log = await recordOf(2);
    const submitter: AnchorSubmitter = {
      submit: () => Promise.reject(new Error('node refused at 10.0.0.1:20000')),
      registered: () => Promise.resolve({ state: 'waiting' }),
    };

    const writing = await writerOver(log, submitter).write();

    expect(writing).toEqual({
      outcome: 'failed',
      reason: 'the anchor could not be submitted',
    });
    // The thrown message could carry an address. The reason is ours.
    expect(JSON.stringify(writing)).not.toContain('10.0.0.1');
    await unchanged();
  });

  it('keeps waiting through a node that blinks, rather than losing a paid-for anchor', async () => {
    const log = await recordOf(2);
    let asks = 0;
    const submitter: AnchorSubmitter = {
      submit: () => Promise.resolve('e'.repeat(64)),
      registered: () => {
        asks += 1;
        if (asks < 3) {
          return Promise.reject(new Error('the node blinked'));
        }
        return Promise.resolve({ state: 'final', data: sentBytes });
      },
    };
    const sentBytes = await (async () => {
      const probe = chainThatKeeps();
      await writerOver(log, probe, { indexAt: join(directory, 'probe.jsonl') }).write();
      return probe.submitted()[0] ?? new Uint8Array();
    })();

    expect((await writerOver(log, submitter).write()).outcome).toBe('anchored');
    expect(asks).toBeGreaterThanOrEqual(3);
  });

  it('reports a record it could not read, and submits nothing', async () => {
    const log = createTrustLog(directory);
    const submitter = chainThatKeeps();

    expect(await writerOver(log, submitter).write()).toEqual({
      outcome: 'failed',
      reason: 'the record could not be read',
    });
    expect(submitter.submitted()).toHaveLength(0);
  });

  it('reports an index it could not read, and submits nothing', async () => {
    // Anchoring without knowing the previous anchor would write a null `prev`
    // and break the back-chain at that point.
    const log = await recordOf(2);
    const submitter = chainThatKeeps();

    const writing = await createAnchorWriter({
      log,
      index: createAnchorIndex(directory),
      submitter,
      queue: createSigningQueue(),
      finalizationTimeoutMs: 1000,
      pollMs: 1,
    }).write();

    expect(writing).toEqual({
      outcome: 'failed',
      reason: 'the anchor index could not be read',
    });
    expect(submitter.submitted()).toHaveLength(0);
  });

  it('says so when the anchor was written but could not be indexed', async () => {
    const log = await recordOf(2);

    expect(await writerOver(log, chainThatKeeps(), { indexAt: directory }).write()).toMatchObject({
      outcome: 'failed',
    });
  });
});

describe('the queue in front of everything that signs', () => {
  /** Record when each piece of signing work entered and left. */
  function trace(): {
    readonly marks: readonly string[];
    readonly signing: (label: string, holdMs: number) => Promise<void>;
  } {
    const marks: string[] = [];
    return {
      marks,
      signing: async (label, holdMs) => {
        marks.push(`${label}:enter`);
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, holdMs);
          timer.unref();
        });
        marks.push(`${label}:leave`);
      },
    };
  }

  /**
   * Whether any piece of work entered while another was still inside.
   *
   * The order the two run in is not the guarantee — whoever reaches the queue
   * first goes first, and an anchor reads two files before it gets there. The
   * guarantee is that neither is ever inside while the other is.
   */
  function overlapped(marks: readonly string[]): boolean {
    let inside = 0;
    for (const mark of marks) {
      inside += mark.endsWith(':enter') ? 1 : -1;
      if (inside > 1) {
        return true;
      }
    }
    return false;
  }

  it('never lets an anchor and a settlement sign at the same time', async () => {
    // The whole point. Instrumented so an overlap fails rather than merely
    // being unlikely.
    const queue = createSigningQueue();
    const { marks, signing } = trace();
    const log = await recordOf(2);

    const submitter = chainThatKeeps({ onSubmit: () => signing('anchor', 20) });
    const anchoring = writerOver(log, submitter, { queue }).write();
    const settling = queue(() => signing('settle', 20));

    await Promise.all([anchoring, settling]);

    expect(overlapped(marks)).toBe(false);
    expect([...marks].sort()).toEqual([
      'anchor:enter',
      'anchor:leave',
      'settle:enter',
      'settle:leave',
    ]);
  });

  it('would have overlapped without the queue, which is what makes that test mean something', async () => {
    // The same two pieces of work with no queue between them. If this did not
    // overlap, the test above would be proving nothing.
    const { marks, signing } = trace();

    await Promise.all([signing('anchor', 20), signing('settle', 20)]);

    expect(overlapped(marks)).toBe(true);
  });

  it('serialises two anchors, and the second names the first', async () => {
    const log = await recordOf(2);
    const queue = createSigningQueue();

    // One writer, asked twice at once: both go through the one queue.
    const first = chainThatKeeps({ transaction: 'a'.repeat(64) });
    const second = chainThatKeeps({ transaction: 'b'.repeat(64) });
    await writerOver(log, first, { queue }).write();
    await log.record(verification('later'));
    await writerOver(log, second, { queue }).write();

    const anchors = await indexLines();
    expect(anchors.map((anchor) => anchor.transaction)).toEqual(['a'.repeat(64), 'b'.repeat(64)]);
    expect(factsFrom(second.submitted()[0] ?? new Uint8Array())).toMatchObject({
      value: { previous: 'a'.repeat(64) },
    });
  });

  it('loses neither of two anchors asked for at the same moment', async () => {
    const log = await recordOf(2);
    const queue = createSigningQueue();

    const [one, two] = await Promise.all([
      writerOver(log, chainThatKeeps({ transaction: 'a'.repeat(64) }), { queue }).write(),
      writerOver(log, chainThatKeeps({ transaction: 'b'.repeat(64) }), { queue }).write(),
    ]);

    expect(one.outcome).toBe('anchored');
    expect(two.outcome).toBe('anchored');
    expect(await indexLines()).toHaveLength(2);
  });

  it('releases the queue before waiting for finalisation, so a payment never waits on that', async () => {
    // The asymmetry that makes the shared queue safe for payments: an anchor
    // holds the queue across its submission and lets go before the wait. If it
    // held the queue through finalisation, the settlement below would not
    // finish until the anchor's deadline had passed.
    const log = await recordOf(2);
    const queue = createSigningQueue();
    const { marks, signing } = trace();

    // Submits at once, then never finalises.
    const submitter = chainThatKeeps({ finalizeAfter: Number.MAX_SAFE_INTEGER });
    const anchoring = writerOver(log, submitter, {
      queue,
      finalizationTimeoutMs: 400,
    }).write();

    await queue(() => signing('settle', 1));

    expect(marks).toEqual(['settle:enter', 'settle:leave']);
    // And the anchor is still waiting at that point, which is the thing being
    // demonstrated: the settlement went through during the anchor's wait.
    expect(await indexLines()).toHaveLength(0);

    expect((await anchoring).outcome).toBe('failed');
  });
});
