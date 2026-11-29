/**
 * Where to pay, and the one substitution that must never happen.
 *
 * The important test here is the last group: the payee comes from the wallet
 * answer, never from the owner account. The cast cannot prove that — agent
 * 1309's wallet and owner hold the same address — so these use a fixture where
 * the two differ, which is the only way the assertion can fail.
 */

import { describe, expect, it } from 'vitest';

import { createBadgeCheck, tokenIdFor } from './badge-check.js';
import { createPayeeLookup, payeeFor, type Payee } from './payee.js';
import type { RegistryAnswer, RegistryClient } from '@voxel-guard/concordium-registry';

/** Agent 1309's wallet, which is also its owner account. */
const WALLET_AND_OWNER = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

/** A wallet that is deliberately not the owner below. */
const OTHER_WALLET = '3t5fnuM3mnK1EUMtf433tCS3YsdZTT7b9HVRCm1Fz4pgGpik2Q';

function registryAnswering(answers: {
  readonly badge?: RegistryAnswer;
  readonly wallet?: RegistryAnswer;
}): RegistryClient {
  return {
    checkBadge: () =>
      Promise.resolve(answers.badge ?? { ok: false, reason: 'not asked for in this test' }),
    agentWallet: () =>
      Promise.resolve(answers.wallet ?? { ok: false, reason: 'not asked for in this test' }),
  };
}

describe("reading the registry's wallet answer", () => {
  it('reads a wallet that is set', () => {
    expect(payeeFor({ agent_wallet: WALLET_AND_OWNER })).toEqual<Payee>({
      outcome: 'wallet',
      account: WALLET_AND_OWNER,
    });
  });

  it('reads an unset wallet as no wallet, not as a failure', () => {
    expect(payeeFor({ agent_wallet: null })).toEqual<Payee>({ outcome: 'no-wallet' });
  });

  it('reads a missing field as no wallet', () => {
    expect(payeeFor({})).toEqual<Payee>({ outcome: 'no-wallet' });
  });

  it.each([
    ['a number', { agent_wallet: 1309 }],
    [
      'a token address, which is a different and shorter thing',
      {
        agent_wallet: 'JyP9USAPxy4jtXQMrtKT9',
      },
    ],
    ['prose', { agent_wallet: 'no wallet is set for this agent' }],
    ['not an object at all', 'nope'],
    ['nothing', null],
  ])('treats %s as an outage, not as no wallet', (_label, payload) => {
    const payee = payeeFor(payload);

    // Guessing "no wallet" here would silently make a payable agent unpayable.
    expect(payee.outcome).toBe('unavailable');
  });

  it('never carries the odd payload in the reason', () => {
    const payee = payeeFor({ agent_wallet: 'suspicious-looking-value' });

    expect(JSON.stringify(payee)).not.toContain('suspicious');
  });
});

describe('asking the registry where to pay', () => {
  it('answers with the wallet', async () => {
    const lookup = createPayeeLookup(
      registryAnswering({ wallet: { ok: true, payload: { agent_wallet: OTHER_WALLET } } }),
    );

    await expect(lookup.find('1309')).resolves.toEqual<Payee>({
      outcome: 'wallet',
      account: OTHER_WALLET,
    });
  });

  it('answers unavailable when the registry could not be reached', async () => {
    const lookup = createPayeeLookup(
      registryAnswering({
        wallet: { ok: false, reason: 'the agent registry could not be reached' },
      }),
    );
    const payee = await lookup.find('1309');

    expect(payee.outcome).toBe('unavailable');
    // Distinguishable from an agent that was asked about and has no wallet.
    expect(payee).not.toEqual<Payee>({ outcome: 'no-wallet' });
  });

  it('never throws, whatever the registry did', async () => {
    for (const wallet of [
      { ok: true, payload: 'prose' } as const,
      { ok: false, reason: 'the agent registry did not answer in time' } as const,
    ]) {
      await expect(
        createPayeeLookup(registryAnswering({ wallet })).find('1'),
      ).resolves.toBeDefined();
    }
  });
});

describe('the payee is never the owner account', () => {
  it('uses the wallet when the wallet and the owner differ', () => {
    // The fixture that makes this test capable of failing: an owner that is
    // not the wallet. Reading `owner_account` here would return the wrong one.
    const payload = { agent_wallet: OTHER_WALLET, owner_account: WALLET_AND_OWNER };

    expect(payeeFor(payload)).toEqual<Payee>({ outcome: 'wallet', account: OTHER_WALLET });
  });

  it('still reads the wallet field when the two coincide', () => {
    // The cast's own shape. On its own this proves nothing, which is the point
    // of the test above it.
    const payload = { agent_wallet: WALLET_AND_OWNER, owner_account: WALLET_AND_OWNER };

    expect(payeeFor(payload)).toEqual<Payee>({ outcome: 'wallet', account: WALLET_AND_OWNER });
  });

  it('reports no wallet even when an owner account is present', () => {
    // An owner is not a fallback. An agent with no routing wallet is unpayable.
    expect(payeeFor({ agent_wallet: null, owner_account: WALLET_AND_OWNER })).toEqual<Payee>({
      outcome: 'no-wallet',
    });
  });
});

describe("an unset wallet says nothing about the agent's badge", () => {
  const VALID_BADGE = {
    token_id: 1309,
    badge_valid: true,
    checks: { on_chain_agent_found: true, card_fetched: true, hash_matches_on_chain: true },
    issues: [],
  };

  it('establishes a legit verdict regardless of the wallet', async () => {
    const badges = createBadgeCheck(
      registryAnswering({
        badge: { ok: true, payload: VALID_BADGE },
        wallet: { ok: true, payload: { agent_wallet: null } },
      }),
    );

    const established = await badges.establish('JyP9USAPxy4jtXQMrtKT9');

    // Legit, and merely unpayable.
    expect(established.result.outcome).toBe('passed');
    expect(established.tokenId).toBe('1309');
  });

  it('carries the token id the registry answered about', async () => {
    const badges = createBadgeCheck(
      registryAnswering({ badge: { ok: true, payload: VALID_BADGE } }),
    );

    // The id comes from the answer, not from the request, so asking about one
    // agent cannot pay another.
    expect((await badges.establish('JyP9USAPxy4jtXQMrtKT9')).tokenId).toBe('1309');
  });

  it('reports no token id when the registry could not be reached', async () => {
    const badges = createBadgeCheck(
      registryAnswering({ badge: { ok: false, reason: 'unreachable' } }),
    );
    const established = await badges.establish('JyP9USAPxy4jtXQMrtKT9');

    expect(established.result.outcome).toBe('unavailable');
    expect(established.tokenId).toBeNull();
  });

  it('reports no token id for an agent claiming nothing, and asks nobody', async () => {
    const badges = createBadgeCheck(registryAnswering({}));
    const established = await badges.establish(null);

    expect(established.result.outcome).toBe('failed');
    expect(established.tokenId).toBeNull();
  });
});

describe('reading a token id', () => {
  it.each([
    [{ token_id: 1309 }, '1309'],
    [{ token_id: '1309' }, '1309'],
    [{ token_id: 0 }, '0'],
  ])('reads %o as %s', (payload, expected) => {
    expect(tokenIdFor(payload)).toBe(expected);
  });

  it.each([
    [{ token_id: -1 }],
    [{ token_id: 1.5 }],
    [{ token_id: 'twelve' }],
    [{ token_id: null }],
    [{}],
    ['prose'],
  ])('reads %o as no id', (payload) => {
    expect(tokenIdFor(payload)).toBeNull();
  });
});
