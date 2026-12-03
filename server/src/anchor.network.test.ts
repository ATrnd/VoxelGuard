/**
 * The anchor against the real Concordium testnet.
 *
 * **This spends real CCD.** One register-data transaction per run, about 5.8
 * CCD of fee from the facilitator account, measured by hand on 2026-12-03.
 * Nothing moves but the fee.
 *
 * Two gates, both deliberate:
 *
 * 1. `vitest.config.mjs` excludes every `*.network.test.ts`, so `npm run check`
 *    — and therefore the commit hook — can never reach this file.
 * 2. `VG_ALLOW_LIVE_PAYMENT=yes` must be set, the same opt-in the EUDemo
 *    payment check uses. Spending CCD and spending EUDemo are both spending.
 *
 * It writes into the **real record and the real index**, because an anchor over
 * a temporary file would prove nothing about the path that runs: the point is
 * that the server's own head reaches the chain and comes back byte-for-byte.
 * That is append-only in both files and costs one line each.
 *
 * Run it with:
 *
 * ```
 * VG_ALLOW_LIVE_PAYMENT=yes npm run test:network --workspace @voxel-guard/server
 * ```
 */

import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { ANCHOR_INDEX_PATH, createAnchorIndex } from './anchor-index.js';
import { anchorBytes, ANCHOR_VERSION, factsFrom } from './anchor-bytes.js';
import { createAnchorSubmitter } from './anchor-node.js';
import { createAnchorWriter } from './anchor.js';
import { createStandingReader } from './anchoring.js';
import { readSettings, type Settings } from './config.js';
import { createTrustLog, LOG_PATH } from './log.js';
import { createSigningQueue } from './signing-queue.js';

/** The opt-in. Any value but exactly `yes` means no. */
const ALLOWED = process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes';

function settingsOrSkip(): Settings | null {
  const read = readSettings(process.env);
  return read.outcome === 'ok' ? read.settings : null;
}

describe('the gate on spending real CCD to anchor', () => {
  it('is asserted rather than assumed: this case needs an explicit opt-in', () => {
    // Always runs, including inside `npm run test:network`. It is the record
    // that the gate exists and what it is called.
    expect(ALLOWED).toBe(process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes');
    if (!ALLOWED) {
      expect(process.env['VG_ALLOW_LIVE_PAYMENT']).not.toBe('yes');
    }
  });

  it('is a second gate, on top of being excluded from the standard checks', async () => {
    const standard = await readFile(new URL('../vitest.config.mjs', import.meta.url), 'utf8');

    expect(standard).toContain('*.network.test.ts');
  });
});

describe.runIf(ALLOWED)('anchoring for real', () => {
  it('registers the head, reads it back byte-for-byte, and indexes it', async () => {
    const settings = settingsOrSkip();
    if (settings === null) {
      throw new Error('the settings could not be read; nothing was submitted');
    }

    const log = createTrustLog(LOG_PATH);
    const index = createAnchorIndex(ANCHOR_INDEX_PATH);

    const before = await log.head();
    expect(before.outcome).toBe('ok');
    if (before.outcome !== 'ok' || before.value.seq === 0) {
      throw new Error('the record is empty or unreadable; play a round before spending a fee');
    }

    const previous = await index.latest();
    expect(previous.outcome).toBe('ok');

    const written = await createAnchorWriter({
      log,
      index,
      submitter: createAnchorSubmitter(settings),
      queue: createSigningQueue(),
      finalizationTimeoutMs: settings.anchorFinalizationTimeoutMs,
    }).write();

    expect(written.outcome).toBe('anchored');
    if (written.outcome !== 'anchored') {
      return;
    }

    // The writer only answers `anchored` once it has read the bytes back and
    // found them equal, so reaching here is already the round trip. These
    // assertions say what it was that came back.
    expect(written.anchor.seq).toBe(before.value.seq);
    expect(written.anchor.hash).toBe(before.value.hash);
    expect(written.anchor.transaction).toMatch(/^[0-9a-f]{64}$/);

    // Read independently of the writer, straight off the chain.
    const registered = await createAnchorSubmitter(settings).registered(written.anchor.transaction);
    expect(registered.state).toBe('final');
    if (registered.state !== 'final') {
      return;
    }

    const expected = anchorBytes({
      version: ANCHOR_VERSION,
      seq: before.value.seq,
      hash: before.value.hash,
      previous: previous.outcome === 'ok' ? (previous.value?.transaction ?? null) : null,
    });
    expect(expected.outcome).toBe('ok');
    if (expected.outcome === 'ok') {
      expect([...registered.data]).toEqual([...expected.value]);
    }

    // What a reader with nothing but the transaction hash would get.
    expect(factsFrom(registered.data)).toEqual({
      outcome: 'ok',
      value: {
        version: ANCHOR_VERSION,
        seq: before.value.seq,
        hash: before.value.hash,
        previous: previous.outcome === 'ok' ? (previous.value?.transaction ?? null) : null,
      },
    });

    // And the record now reads as anchored, through the same path the page uses.
    const view = await log.read();
    expect(view.outcome).toBe('ok');
    if (view.outcome === 'ok') {
      const standing = await createStandingReader({
        index,
        submitter: createAnchorSubmitter(settings),
        timeoutMs: settings.nodeTimeoutMs,
      }).standing(view.value.entries);

      expect(standing).toMatchObject({
        outcome: 'anchored',
        seq: before.value.seq,
        transaction: written.anchor.transaction,
      });
    }
  }, 180_000);
});
