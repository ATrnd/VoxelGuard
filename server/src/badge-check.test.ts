/**
 * The mapping from what the registry said to what the game understands.
 *
 * Pure, so no network and no stand-in needed for most of it: the order of the
 * rules is the thing under test.
 */

import { describe, expect, it } from 'vitest';

import {
  claimProblemOf,
  createBadgeCheck,
  looksLikeTokenAddress,
  tokenIdFor,
  verdictFor,
} from './badge-check.js';
import type { RegistryAnswer, RegistryClient } from '@voxel-guard/concordium-registry';

const LEGIT_ADDRESS = 'JyP9USAPxy4jtXQMrtKT9';

/** Every check the registry reports for a healthy badge. */
const ALL_PASSING = {
  on_chain_agent_found: true,
  status_active: true,
  has_agent_uri: true,
  card_fetched: true,
  hash_matches_on_chain: true,
  badge_present: true,
  // The real registry carries this string inside an object of booleans.
  badge_embedding: 'extension',
  badge_well_formed: true,
};

/** The numeric id the registry answers with, beside the address it was asked about. */
const LEGIT_TOKEN_ID = 1309;

function report(overrides: Record<string, unknown> = {}, badgeValid = true): unknown {
  return {
    token_address: LEGIT_ADDRESS,
    token_id: LEGIT_TOKEN_ID,
    badge_valid: badgeValid,
    checks: { ...ALL_PASSING, ...overrides },
    issues: [],
  };
}

function registryThatSays(answer: RegistryAnswer): RegistryClient & { calls: number } {
  const client = {
    calls: 0,
    checkBadge: () => {
      client.calls += 1;
      return Promise.resolve(answer);
    },
    // Where to pay is a different question, answered by payee.ts. A badge
    // check must never reach it, so this stand-in refuses rather than answers.
    agentWallet: () => Promise.reject(new Error('a badge check must not ask where to pay')),
  };
  return client;
}

describe('what a claimed token must look like', () => {
  it.each([LEGIT_ADDRESS, 'JyP9XjhfyVMA6MyyU4S8Y'])('accepts the token address %s', (value) => {
    expect(looksLikeTokenAddress(value)).toBe(true);
    expect(claimProblemOf(value)).toBeNull();
  });

  it.each([
    ['a numeric token id', '1484'],
    ['a CAIP composite', 'ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:JyP9XjhfyVMA6MyyU4S8Y'],
    ['a URL', 'https://example.com/JyP9USAPxy4jtXQMrtKT9'],
    ['an account address', '3kBx2h5Y2veb4hZgAJWPrr8RyQESKm5TjzF3ti1QQ4VSYLwK1G'],
    ['something with a slash', 'JyP9USAPxy4jtXQ/rtKT9'],
    ['empty', ''],
  ])('refuses %s', (_label, value) => {
    expect(looksLikeTokenAddress(value)).toBe(false);
    expect(claimProblemOf(value)).toBe('malformed-token');
  });
});

describe('the mapping, in its fixed order', () => {
  it('a valid badge is legit', () => {
    expect(verdictFor(report())).toMatchObject({ outcome: 'passed', role: 'legit' });
  });

  it('an agent not found on chain is a stranger, not a villain', () => {
    // The obligation the service-interfaces change recorded.
    const verdict = verdictFor(report({ on_chain_agent_found: false, card_fetched: false }, false));

    expect(verdict).toMatchObject({ outcome: 'failed', role: 'stranger' });
  });

  it('a card that could not be fetched is unavailable, not a villain', () => {
    const verdict = verdictFor(report({ card_fetched: false }, false));

    expect(verdict.outcome).toBe('unavailable');
    expect(verdict).not.toHaveProperty('role');
  });

  it('is unavailable even when other checks failed too', () => {
    // An outage is read before any verdict, so the other failures do not make
    // this a villain.
    const verdict = verdictFor(
      report({ card_fetched: false, hash_matches_on_chain: false, badge_present: false }, false),
    );

    expect(verdict.outcome).toBe('unavailable');
  });

  it('a found agent whose badge does not hold up is a villain', () => {
    const verdict = verdictFor(report({ hash_matches_on_chain: false }, false));

    expect(verdict).toMatchObject({ outcome: 'failed', role: 'villain' });
  });

  it('is a villain for any other way of being invalid', () => {
    const verdict = verdictFor(report({ status_active: false }, false));

    expect(verdict).toMatchObject({ outcome: 'failed', role: 'villain' });
  });

  it('is a villain when the registry says nothing useful at all', () => {
    // Not an outage: the registry answered, and the answer was not a valid
    // badge. An outage is the client's business, not the mapping's.
    expect(verdictFor({})).toMatchObject({ outcome: 'failed', role: 'villain' });
  });
});

describe('the checks a verdict carries', () => {
  it('carries each boolean check with its name', () => {
    const verdict = verdictFor(report({ hash_matches_on_chain: false }, false));

    expect(verdict.outcome === 'failed' && verdict.checks).toContainEqual({
      name: 'hash_matches_on_chain',
      passed: false,
    });
    expect(verdict.outcome === 'failed' && verdict.checks).toContainEqual({
      name: 'card_fetched',
      passed: true,
    });
  });

  it('ignores a check whose value is not true or false', () => {
    const verdict = verdictFor(report());

    const names = verdict.outcome === 'passed' ? verdict.checks.map((check) => check.name) : [];
    expect(names).not.toContain('badge_embedding');
    expect(JSON.stringify(verdict)).not.toContain('extension');
  });

  it('carries the issues as field, severity and message', () => {
    const verdict = verdictFor({
      badge_valid: false,
      checks: ALL_PASSING,
      issues: [
        {
          severity: 'error',
          field: 'metadata_hash',
          message: 'card SHA-256 does not match the on-chain metadata_hash',
          expected: '22d0a652f9c1e4b8a7d3f5e9c2b4a6d8f1e3c5a7b9d2f4e6c8a1b3d5f7e9c2b4',
          actual: 'd3ec2dbd1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d',
        },
      ],
    });

    expect(verdict.outcome === 'failed' && verdict.issues).toEqual([
      {
        field: 'metadata_hash',
        severity: 'error',
        message: 'card SHA-256 does not match the on-chain metadata_hash',
      },
    ]);
  });

  it('drops the hashes, which mean nothing outside the registry', () => {
    const verdict = verdictFor({
      badge_valid: false,
      checks: ALL_PASSING,
      issues: [
        {
          severity: 'error',
          field: 'metadata_hash',
          message: 'does not match',
          expected: '22d0a652f9c1e4b8a7d3f5e9c2b4a6d8f1e3c5a7b9d2f4e6c8a1b3d5f7e9c2b4',
          actual: 'd3ec2dbd1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d',
        },
      ],
    });

    // No 64-character hex string survives into the result.
    expect(JSON.stringify(verdict)).not.toMatch(/[0-9a-f]{64}/);
  });

  it('carries nothing at all when the check could not be run', () => {
    const verdict = verdictFor(report({ card_fetched: false }, false));

    expect(verdict).not.toHaveProperty('checks');
    expect(verdict).not.toHaveProperty('issues');
  });
});

describe('the agent a verdict names', () => {
  it('names the agent the registry named, when it named one', () => {
    const verdict = verdictFor(report());

    expect(verdict.outcome === 'passed' && verdict.tokenId).toBe('1309');
  });

  it('names a caught disguise too, because being caught needs an identity', () => {
    const verdict = verdictFor(report({ hash_matches_on_chain: false }, false));

    expect(verdict).toMatchObject({ outcome: 'failed', role: 'villain', tokenId: '1309' });
  });

  it('names nobody when the registry has no record of the claim', () => {
    // The payload still echoes the id it was asked about, which is exactly the
    // value that must not come back: nobody confirmed it.
    const verdict = verdictFor(report({ on_chain_agent_found: false }, false));

    expect(verdict).toMatchObject({ outcome: 'failed', role: 'stranger', tokenId: null });
  });

  it('names nobody when nothing was claimed', async () => {
    const registry = registryThatSays({ ok: true, payload: report() });

    const result = await createBadgeCheck(registry).check(null);

    expect(registry.calls).toBe(0);
    expect(result).toMatchObject({ outcome: 'failed', tokenId: null });
  });

  it('has nowhere to name anybody when the check could not be run', async () => {
    const registry = registryThatSays({ ok: false, reason: 'the registry was unreachable' });

    const result = await createBadgeCheck(registry).check(LEGIT_ADDRESS);

    expect(result).not.toHaveProperty('tokenId');
  });

  it('reads the id whether the registry sends a number or a numeric string', () => {
    expect(tokenIdFor({ token_id: 1309 })).toBe('1309');
    expect(tokenIdFor({ token_id: '1309' })).toBe('1309');
  });

  it.each([
    ['missing', {}],
    ['a negative number', { token_id: -1 }],
    ['a fraction', { token_id: 1.5 }],
    ['text that is not a number', { token_id: 'JyP9USAPxy4jtXQMrtKT9' }],
    ['not an object at all', 'nonsense'],
  ])('names nobody when the id is %s', (_label, payload) => {
    expect(tokenIdFor(payload)).toBeNull();
  });

  it('still hands the id to paying as its own value, beside the verdict', async () => {
    const registry = registryThatSays({ ok: true, payload: report() });

    const established = await createBadgeCheck(registry).establish(LEGIT_ADDRESS);

    // Both come from the same answer, so the two can never disagree — but they
    // stay separate values, and only this one may route a payment.
    expect(established.tokenId).toBe('1309');
    expect(established.result).toMatchObject({ outcome: 'passed', tokenId: '1309' });
  });
});

describe('the badge check as a whole', () => {
  it('asks the registry and maps what it said', async () => {
    const registry = registryThatSays({ ok: true, payload: report() });

    const result = await createBadgeCheck(registry).check(LEGIT_ADDRESS);

    expect(registry.calls).toBe(1);
    expect(result).toMatchObject({ outcome: 'passed', role: 'legit' });
  });

  it('is unavailable when the registry was not able to answer', async () => {
    const registry = registryThatSays({ ok: false, reason: 'the registry was unreachable' });

    const result = await createBadgeCheck(registry).check(LEGIT_ADDRESS);

    expect(result).toEqual({
      outcome: 'unavailable',
      reason: 'the registry was unreachable',
    });
  });

  it('calls nothing at all when the agent claims no token', async () => {
    const registry = registryThatSays({ ok: true, payload: report() });

    const result = await createBadgeCheck(registry).check(null);

    expect(registry.calls).toBe(0);
    expect(result).toMatchObject({ outcome: 'failed', role: 'stranger' });
  });

  it('says why an agent claiming nothing is a stranger', async () => {
    const registry = registryThatSays({ ok: true, payload: report() });

    const result = await createBadgeCheck(registry).check(null);

    expect(result.outcome === 'failed' && result.checks).toContainEqual({
      name: 'on_chain_agent_found',
      passed: false,
    });
  });
});
