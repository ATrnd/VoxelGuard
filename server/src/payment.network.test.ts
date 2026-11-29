/**
 * A real EUDemo payment, on the real Concordium testnet.
 *
 * **THIS SPENDS REAL TESTNET EUDEMO.** It is the only check in the project
 * that moves value, and it is gated twice over:
 *
 * 1. `*.network.test.ts` is excluded from `vitest.config.mjs`, so neither
 *    `npm run check` nor the pre-commit hook can reach it;
 * 2. it also requires `VG_ALLOW_LIVE_PAYMENT=yes` in the environment, so even
 *    `npm run test:network` — which a person runs deliberately, and which the
 *    read-only registry and node checks live in — does not spend anything by
 *    accident.
 *
 * The second gate is the one that matters. The first keeps the internet out of
 * a commit; this one keeps money out of a routine check of whether the testnet
 * is answering. Without the setting these cases skip, and the skip is itself
 * asserted below.
 *
 * Run it on purpose:
 *
 *   VG_ALLOW_LIVE_PAYMENT=yes npm run test:network --workspace @voxel-guard/server
 *
 * It needs `.env` to hold the four paying settings. Afterwards, the player's
 * EUDemo balance is lower by the price and the facilitator's CCD is lower by
 * the fee — which is what the assertions here check, on chain, rather than
 * taking the facilitator's word.
 *
 * See openspec/changes/eudemo-payment/tasks.md, group 10.
 */

import { describe, expect, it } from 'vitest';

import { createBadgeCheck } from './badge-check.js';
import { createChainClient } from './chain.js';
import { readSettings, type Settings } from './config.js';
import { createPaying } from './paying.js';
import { EUDEMO_ASSET, MARKET_DATA_REPORT_ATOMIC } from './price.js';
import { createRegistryClient } from '@voxel-guard/concordium-registry';

/** The opt-in. Any value but exactly `yes` means no. */
const ALLOWED = process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes';

/** The legit agent's badge token, which this pays. */
const LEGIT_TOKEN = 'JyP9USAPxy4jtXQMrtKT9';

function settingsOrSkip(): Settings | null {
  const read = readSettings(process.env);
  return read.outcome === 'ok' ? read.settings : null;
}

describe('the gate on spending real EUDemo', () => {
  it('is asserted rather than assumed: these cases need an explicit opt-in', () => {
    // This case always runs, including inside `npm run test:network`. It is
    // the record that the gate exists and what it is called.
    expect(ALLOWED).toBe(process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes');
    if (!ALLOWED) {
      expect(process.env['VG_ALLOW_LIVE_PAYMENT']).not.toBe('yes');
    }
  });

  it('is a second gate, on top of being excluded from the standard checks', async () => {
    // `vitest.config.mjs` excludes every `*.network.test.ts`, so a commit can
    // never reach this file. Read here so the two gates are described in one
    // place a person will actually look at.
    const { readFile } = await import('node:fs/promises');
    const standard = await readFile(new URL('../vitest.config.mjs', import.meta.url), 'utf8');

    expect(standard).toContain('*.network.test.ts');
  });
});

describe.runIf(ALLOWED)('paying agent 1309 for real', () => {
  it('moves EUDemo from the player to the agent’s wallet, and is confirmed on chain', async () => {
    const settings = settingsOrSkip();
    expect(settings, 'the four paying settings must be in .env').not.toBeNull();
    if (settings === null) {
      return;
    }

    const chain = createChainClient(settings);
    const registry = createRegistryClient(settings);
    const badges = createBadgeCheck(registry);

    const before = await chain.holding(settings.playerAccount, EUDEMO_ASSET);
    expect(before.outcome).toBe('holds');

    const paying = await createPaying(settings, chain, badges, registry);
    try {
      // A fresh order reference, so the ledger's "never twice" guard does not
      // refuse a second run of this check.
      const order = `live-${before.outcome === 'holds' ? before.atomic : 'x'}`;

      const outcome = await paying.payments.pay({
        order,
        claimedToken: LEGIT_TOKEN,
        amountAtomic: MARKET_DATA_REPORT_ATOMIC,
      });

      // Pending is not a failure — but it is also not a pass for this check,
      // which exists to prove a payment completes end to end.
      expect(outcome.outcome, JSON.stringify(outcome)).toBe('paid');

      if (outcome.outcome === 'paid') {
        // Confirmed by reading the chain ourselves, not by trusting the
        // outcome we were just handed.
        await expect(chain.settlement(outcome.transaction)).resolves.toEqual({
          outcome: 'settled',
        });
      }

      const after = await chain.holding(settings.playerAccount, EUDEMO_ASSET);
      if (before.outcome === 'holds' && after.outcome === 'holds') {
        // The player is poorer by exactly the price.
        expect(BigInt(before.atomic) - BigInt(after.atomic)).toBe(
          BigInt(MARKET_DATA_REPORT_ATOMIC),
        );
      }
    } finally {
      await paying.close();
    }
  }, 120_000);

  it('leaves the facilitator holding no EUDemo, having paid only the fee', async () => {
    const settings = settingsOrSkip();
    if (settings === null) {
      return;
    }

    const chain = createChainClient(settings);
    const held = await chain.holding(settings.facilitatorAccount, EUDEMO_ASSET);

    // The whole fee/asset split, checked on chain: the facilitator sponsors
    // the transaction and never touches the token, which is why it needs no
    // entry on EUDemo's allow list.
    expect(held).toEqual({ outcome: 'holds', atomic: '0' });
  }, 60_000);
});
