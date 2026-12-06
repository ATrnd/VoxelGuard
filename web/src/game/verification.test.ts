import { describe, expect, it } from 'vitest';

import {
  hasEstablishedRole,
  isLegit,
  toAgentId,
  toAgentTokenId,
  toRegistryTokenId,
  UNESTABLISHED_ROLE,
  type Agent,
} from './agent';
import { revealRole, type VerificationResult } from './verification';

/**
 * A verdict, with the checks it was based on.
 *
 * A passed or failed result carries its checks, so these say what was examined
 * rather than repeating empty arrays at every call.
 */
function passed(): Extract<VerificationResult, { outcome: 'passed' }> {
  return {
    outcome: 'passed',
    role: 'legit',
    tokenId: toRegistryTokenId('1309'),
    checks: [{ name: 'hash_matches_on_chain', passed: true }],
    issues: [],
  };
}

function failed(role: 'villain' | 'stranger'): Extract<VerificationResult, { outcome: 'failed' }> {
  return {
    outcome: 'failed',
    role,
    // A stranger is in no registry, so nothing named it.
    tokenId: role === 'stranger' ? null : toRegistryTokenId('1484'),
    checks: [{ name: 'hash_matches_on_chain', passed: false }],
    issues: [{ field: 'metadata_hash', severity: 'error', message: 'does not match' }],
  };
}

function anUnverifiedAgent(): Agent {
  return {
    id: toAgentId('agent-1'),
    displayName: 'Marketa',
    claimedService: 'market data report',
    claimedTokenId: toAgentTokenId('JyP9USAPxy4jtXQMrtKT9'),
    roleKnowledge: UNESTABLISHED_ROLE,
  };
}

function establishedRole(agent: Agent): string {
  return agent.roleKnowledge.kind === 'established' ? agent.roleKnowledge.role : 'none';
}

describe('revealRole', () => {
  it('establishes legit from a verification that passed', () => {
    const revealed = revealRole(anUnverifiedAgent(), passed());

    expect(hasEstablishedRole(revealed)).toBe(true);
    expect(establishedRole(revealed)).toBe('legit');
    expect(isLegit(revealed)).toBe(true);
  });

  it('establishes villain from a verification that failed', () => {
    const revealed = revealRole(anUnverifiedAgent(), failed('villain'));

    expect(establishedRole(revealed)).toBe('villain');
    expect(isLegit(revealed)).toBe(false);
  });

  it('establishes stranger from a verification that failed', () => {
    const revealed = revealRole(anUnverifiedAgent(), failed('stranger'));

    expect(establishedRole(revealed)).toBe('stranger');
    expect(isLegit(revealed)).toBe(false);
  });

  it('leaves the original agent reading as not yet established', () => {
    const original = anUnverifiedAgent();
    const revealed = revealRole(original, passed());

    expect(revealed).not.toBe(original);
    expect(hasEstablishedRole(original)).toBe(false);
    expect(establishedRole(original)).toBe('none');
  });

  it('carries the rest of the agent through unchanged', () => {
    const original = anUnverifiedAgent();
    const revealed = revealRole(original, passed());

    expect(revealed.id).toBe(original.id);
    expect(revealed.displayName).toBe(original.displayName);
    expect(revealed.claimedService).toBe(original.claimedService);
    expect(revealed.claimedTokenId).toBe(original.claimedTokenId);
  });
});

describe('a check that could not run', () => {
  it('reveals no role at all', () => {
    const unavailable: VerificationResult = { outcome: 'unavailable', reason: 'server down' };

    expect('role' in unavailable).toBe(false);
    expect(Object.keys(unavailable).sort()).toEqual(['outcome', 'reason']);
  });

  it('carries no checks that could imply a verdict', () => {
    const unavailable: VerificationResult = { outcome: 'unavailable', reason: 'server down' };

    // Not merely absent: the type has nowhere to put them, so there is nothing
    // here to read a role out of.
    expect('checks' in unavailable).toBe(false);
    expect('issues' in unavailable).toBe(false);
  });

  it('says nothing that could brand the agent', () => {
    const unavailable: VerificationResult = { outcome: 'unavailable', reason: 'network timeout' };

    expect(JSON.stringify(unavailable)).not.toMatch(/legit|villain|stranger/);
  });
});

describe('verification results are recordable', () => {
  it('round-trip through JSON unchanged', () => {
    const results: readonly VerificationResult[] = [
      passed(),
      failed('villain'),
      failed('stranger'),
      { outcome: 'unavailable', reason: 'server down' },
    ];

    results.forEach((result) => {
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    });
  });

  it('round-trips the checks it carries, in the same order', () => {
    const result: VerificationResult = {
      outcome: 'failed',
      role: 'villain',
      tokenId: toRegistryTokenId('1484'),
      checks: [
        { name: 'on_chain_agent_found', passed: true },
        { name: 'card_fetched', passed: true },
        { name: 'hash_matches_on_chain', passed: false },
      ],
      issues: [{ field: 'metadata_hash', severity: 'error', message: 'does not match' }],
    };

    const readBack = JSON.parse(JSON.stringify(result)) as VerificationResult;

    expect(readBack).toEqual(result);
    expect(readBack.outcome === 'failed' && readBack.checks.map((check) => check.name)).toEqual([
      'on_chain_agent_found',
      'card_fetched',
      'hash_matches_on_chain',
    ]);
  });
});
