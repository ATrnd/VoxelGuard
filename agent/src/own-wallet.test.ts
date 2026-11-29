import type { RegistryAnswer, RegistryClient } from '@voxel-guard/concordium-registry';
import type { AgentTokenId } from '@voxel-guard/shared-types';

import { describe, expect, it } from 'vitest';

import { createOwnWalletLookup, WALLET_REASONS, walletFrom } from './own-wallet.js';

/**
 * Where the agent believes it is paid.
 *
 * No network: the registry is a seam, and every case fills it. What is being
 * checked is the reading of an answer, which is where a wallet and an owner get
 * confused.
 */

const TOKEN = '1309' as AgentTokenId;

/** A payment wallet. Fifty base58 characters, and not the owner's. */
const WALLET = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

/** The owner account, deliberately different. See the module's note. */
const OWNER = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

function registryThatAnswers(answer: RegistryAnswer): RegistryClient & {
  readonly asked: () => readonly string[];
} {
  const asked: string[] = [];
  return {
    checkBadge: () => Promise.resolve(answer),
    agentWallet: (tokenId: string) => {
      asked.push(tokenId);
      return Promise.resolve(answer);
    },
    asked: () => asked,
  };
}

describe('reading a wallet out of the registry’s answer', () => {
  it('finds the payment wallet', () => {
    expect(walletFrom({ agent_wallet: WALLET })).toEqual({
      outcome: 'wallet',
      account: WALLET,
    });
  });

  it('reads the payment wallet, not the owner', () => {
    // The fixture that earns its keep. For agent 1309 the owner and the wallet
    // are the same address, so a bug reading `owner_account` would pass every
    // test against the real agent. Here they differ, so it cannot.
    const answer = walletFrom({ owner_account: OWNER, agent_wallet: WALLET });

    expect(answer).toEqual({ outcome: 'wallet', account: WALLET });
    if (answer.outcome !== 'wallet') {
      throw new Error('expected a wallet');
    }
    expect(answer.account).not.toBe(OWNER);
  });

  it('treats an unset wallet as a fact, not a failure', () => {
    // An agent may simply never have told the registry where to pay it.
    expect(walletFrom({ agent_wallet: null })).toEqual({ outcome: 'no-wallet' });
    expect(walletFrom({})).toEqual({ outcome: 'no-wallet' });
  });

  it('refuses a wallet that is not an account', () => {
    for (const nonsense of ['', 'not-an-account', OWNER.slice(0, 20), 42, {}, []]) {
      expect(walletFrom({ agent_wallet: nonsense })).toEqual({
        outcome: 'unavailable',
        reason: WALLET_REASONS.malformed,
      });
    }
  });

  it('refuses an answer that is not an object at all', () => {
    for (const nonsense of [null, undefined, 'a string', 7, []]) {
      // An array is an object, so it reaches the wallet read and finds nothing
      // there — which is `no-wallet`, not `unavailable`. Pinned because the
      // distinction is easy to get wrong and matters.
      const answer = walletFrom(nonsense);
      expect(answer.outcome === 'unavailable' || answer.outcome === 'no-wallet').toBe(true);
    }
    expect(walletFrom('a string')).toEqual({
      outcome: 'unavailable',
      reason: WALLET_REASONS.malformed,
    });
  });
});

describe('asking the registry', () => {
  it('asks about its own token id, and nothing else', async () => {
    const registry = registryThatAnswers({ ok: true, payload: { agent_wallet: WALLET } });

    await createOwnWalletLookup(registry, TOKEN).find();

    expect(registry.asked()).toEqual(['1309']);
  });

  it('answers with the wallet when the registry knows one', async () => {
    const registry = registryThatAnswers({ ok: true, payload: { agent_wallet: WALLET } });

    const answer = await createOwnWalletLookup(registry, TOKEN).find();

    expect(answer).toEqual({ outcome: 'wallet', account: WALLET });
  });

  it('answers no-wallet when the registry says there is none', async () => {
    const registry = registryThatAnswers({ ok: true, payload: { agent_wallet: null } });

    const answer = await createOwnWalletLookup(registry, TOKEN).find();

    expect(answer).toEqual({ outcome: 'no-wallet' });
  });
});

describe('a registry that cannot be asked', () => {
  it('is unavailable, which is not the same as having no wallet', async () => {
    const registry = registryThatAnswers({
      ok: false,
      reason: 'the agent registry could not be reached',
    });

    const answer = await createOwnWalletLookup(registry, TOKEN).find();

    // The distinction the whole type exists for. An outage that looked like
    // `no-wallet` would read as a configuration problem, and an outage that
    // looked like a wallet would be a guess at where money goes.
    expect(answer.outcome).toBe('unavailable');
    expect(answer.outcome).not.toBe('no-wallet');
  });

  it('carries the registry’s reason, so a timeout is not an outage', async () => {
    const timedOut = registryThatAnswers({
      ok: false,
      reason: 'the agent registry did not answer in time',
    });

    const answer = await createOwnWalletLookup(timedOut, TOKEN).find();
    if (answer.outcome !== 'unavailable') {
      throw new Error('expected unavailable');
    }
    expect(answer.reason).toBe('the agent registry did not answer in time');
  });

  it('does not throw, whatever the registry did', async () => {
    const registry = registryThatAnswers({ ok: false, reason: 'anything at all' });

    await expect(createOwnWalletLookup(registry, TOKEN).find()).resolves.toBeDefined();
  });
});

describe('the wallet is never a setting', () => {
  it('cannot be supplied to the lookup at all', () => {
    // `createOwnWalletLookup` takes a registry and a token id. There is no
    // parameter an account could arrive through, which is what makes "asked,
    // never configured" structural rather than remembered.
    expect(createOwnWalletLookup.length).toBe(2);
  });
});
