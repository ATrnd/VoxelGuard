/**
 * The reveal table, and the four rows over the registry's real checks.
 *
 * The check names here are the registry's own, as `badge-check.test.ts` holds
 * them, so a row mapped to a name the registry does not send would show as
 * "not checked" here rather than passing quietly.
 */

import { describe, expect, it } from 'vitest';

import { toRegistryTokenId, type VerificationResult } from '../game/index';

import {
  CHECK_ROWS,
  isUnfinished,
  REASONS,
  reasonFor,
  revealFrom,
  rowsFor,
  ROW_STATE_WORDS,
  tallyFor,
  tallyLine,
} from './agent-card-verdict';

/** Every check the registry reports for a healthy badge, in its own order. */
const HEALTHY = [
  'on_chain_agent_found',
  'status_active',
  'has_agent_uri',
  'card_fetched',
  'hash_matches_on_chain',
  'badge_present',
  'badge_well_formed',
] as const;

function passedResult(failing: readonly string[] = []): VerificationResult {
  return {
    outcome: 'passed',
    role: 'legit',
    tokenId: toRegistryTokenId('1309'),
    checks: HEALTHY.map((name) => ({ name, passed: !failing.includes(name) })),
    issues: [],
  };
}

function failedResult(failing: readonly string[]): VerificationResult {
  return {
    outcome: 'failed',
    role: 'villain',
    tokenId: toRegistryTokenId('1484'),
    checks: HEALTHY.map((name) => ({ name, passed: !failing.includes(name) })),
    issues: [],
  };
}

/** What the server really sends for an agent that claimed nothing. */
const CLAIMED_NOTHING: VerificationResult = {
  outcome: 'failed',
  role: 'stranger',
  tokenId: null,
  checks: [{ name: 'on_chain_agent_found', passed: false }],
  issues: [
    { field: 'claimed_token', severity: 'error', message: 'the agent claims no on-chain token' },
  ],
};

const UNAVAILABLE: VerificationResult = {
  outcome: 'unavailable',
  reason: "the agent's card could not be fetched, so the badge could not be checked",
};

describe('which face a verdict reveals', () => {
  it('reveals nothing before a check has answered', () => {
    expect(revealFrom(true, null)).toBe('unrevealed');
    expect(revealFrom(false, null)).toBe('unrevealed');
  });

  it('reveals nothing when the check could not be completed', () => {
    expect(revealFrom(true, UNAVAILABLE)).toBe('unrevealed');
    expect(isUnfinished(UNAVAILABLE)).toBe(true);
  });

  it('reveals a pass', () => {
    expect(revealFrom(true, passedResult())).toBe('passed');
  });

  it('reveals an impostor when an agent that claimed an identity fails', () => {
    expect(revealFrom(true, failedResult(['hash_matches_on_chain']))).toBe('impostor');
  });

  it('reveals an unknown agent when one that claimed nothing fails', () => {
    expect(revealFrom(false, CLAIMED_NOTHING)).toBe('unknown');
  });

  it('calls a claim the registry never confirmed an impostor, not an unknown', () => {
    // The server reads this as a stranger, and for its purposes that is right.
    // The card goes by the claim: this agent did claim an identity, and the
    // claim did not hold. Reading the answer's own role would mislabel it.
    const registryHasNoRecord: VerificationResult = {
      outcome: 'failed',
      role: 'stranger',
      tokenId: null,
      checks: [{ name: 'on_chain_agent_found', passed: false }],
      issues: [],
    };

    expect(revealFrom(true, registryHasNoRecord)).toBe('impostor');
  });

  it.each([
    ['impostor', 'impostor', false, REASONS.impostor],
    ['unknown', 'unknown', false, REASONS.unknown],
    ['an unfinished check', 'unrevealed', true, REASONS.unavailable],
    ['a pass', 'passed', false, null],
  ] as const)('gives the brief’s reason for %s', (_label, reveal, unfinished, expected) => {
    expect(reasonFor(reveal, unfinished)).toBe(expected);
  });
});

describe('the four rows over the real checks', () => {
  it('names the brief’s four rows, in order', () => {
    expect(CHECK_ROWS.map((row) => row.label)).toEqual([
      'Listed in the Agent Registry',
      "Owner's identity verified",
      'Agent Card matches the chain',
      'Agent is active',
    ]);
  });

  it('maps every one of the registry’s seven booleans and nothing else', () => {
    const mapped = CHECK_ROWS.flatMap((row) => row.checks);

    expect(new Set(mapped)).toEqual(new Set(HEALTHY));
    expect(mapped).toHaveLength(HEALTHY.length);
    // The one the registry sends as a string, which must never be a row's.
    expect(mapped).not.toContain('badge_embedding');
  });

  it('passes all four when all seven passed', () => {
    expect(rowsFor(passedResult()).map((row) => row.state)).toEqual([
      'passed',
      'passed',
      'passed',
      'passed',
    ]);
    expect(tallyLine(tallyFor(passedResult()))).toBe('7 of 7 checks passed');
  });

  it('leaves three rows not checked for an agent that claimed nothing', () => {
    expect(rowsFor(CLAIMED_NOTHING).map((row) => row.state)).toEqual([
      'failed',
      'not-checked',
      'not-checked',
      'not-checked',
    ]);
  });

  it('fails a row of several checks when one of them failed', () => {
    // 'Agent Card matches the chain' is three checks; this fails only the hash.
    const rows = rowsFor(failedResult(['hash_matches_on_chain']));

    expect(rows[2]).toMatchObject({ label: 'Agent Card matches the chain', state: 'failed' });
  });

  it('shows the caught villain’s other rows as they really answered', () => {
    // The brief's mock blanks the rows after the failing one. The real answer
    // carries all seven, so 'Agent is active' really did pass and says so.
    // design.md decision 1: the answer wins over the screenshot.
    const rows = rowsFor(failedResult(['hash_matches_on_chain']));

    expect(rows.map((row) => row.state)).toEqual(['passed', 'passed', 'failed', 'passed']);
  });

  it('fails a partly answered row rather than passing it on what did answer', () => {
    const partly: VerificationResult = {
      outcome: 'failed',
      role: 'villain',
      tokenId: toRegistryTokenId('1484'),
      // 'Owner's identity verified' needs both; only one is here, and it passed.
      checks: [{ name: 'badge_present', passed: true }],
      issues: [],
    };

    expect(rowsFor(partly)[1]).toMatchObject({ state: 'failed' });
  });

  it('shows every row as checking while a check is running', () => {
    expect(rowsFor(null, true).map((row) => row.state)).toEqual([
      'checking',
      'checking',
      'checking',
      'checking',
    ]);
  });

  it('shows nothing decided when the check could not be completed', () => {
    expect(rowsFor(UNAVAILABLE).every((row) => row.state === 'not-checked')).toBe(true);
    expect(tallyFor(UNAVAILABLE)).toBeNull();
  });

  it('gives every row state a word for a screen reader', () => {
    for (const row of rowsFor(passedResult())) {
      expect(ROW_STATE_WORDS[row.state]).toBeTruthy();
    }
    expect(ROW_STATE_WORDS['not-checked']).toBe('not checked');
  });
});

describe('the N of M line', () => {
  it('counts an extra check the registry added, and gives it no row', () => {
    const withExtra: VerificationResult = {
      outcome: 'passed',
      role: 'legit',
      tokenId: toRegistryTokenId('1309'),
      checks: [
        ...HEALTHY.map((name) => ({ name, passed: true })),
        { name: 'owner_matches', passed: false },
      ],
      issues: [],
    };

    expect(tallyFor(withExtra)).toEqual({ passed: 7, total: 8 });
    expect(tallyLine(tallyFor(withExtra))).toBe('7 of 8 checks passed');
    // It joins no row: the four are still exactly the four.
    expect(rowsFor(withExtra)).toHaveLength(4);
    expect(rowsFor(withExtra).map((row) => row.state)).toEqual([
      'passed',
      'passed',
      'passed',
      'passed',
    ]);
  });

  it('is not shown when the answer carries only the four rows’ worth', () => {
    const four: VerificationResult = {
      outcome: 'passed',
      role: 'legit',
      tokenId: toRegistryTokenId('1309'),
      checks: [
        { name: 'on_chain_agent_found', passed: true },
        { name: 'badge_present', passed: true },
        { name: 'card_fetched', passed: true },
        { name: 'status_active', passed: true },
      ],
      issues: [],
    };

    expect(tallyLine(tallyFor(four))).toBeNull();
  });

  it('is not shown at all without an answer', () => {
    expect(tallyLine(tallyFor(null))).toBeNull();
  });
});
