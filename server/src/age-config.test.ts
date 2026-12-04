/**
 * That the age check's settings are read, checked, and written down.
 *
 * The distinction under test is the one an operator meets first: the two
 * settings that express a *policy* are required, because a server that chose
 * one would enforce something nobody asked for; the three that express a
 * *limit* are optional and fall back to finite values, because an absent limit
 * must never mean no limit.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT, DEFAULT_AGE_SESSION_TTL_MS } from './config.js';
import { readSettings, type Problem } from './config.js';

const EXAMPLE = fileURLToPath(new URL('../../.env.example', import.meta.url));

/** Everything the server needs, minus whatever a test is about. */
const COMPLETE: Record<string, string> = {
  CCD_NETWORK: 'testnet',
  CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
  CCD_NODE_PORT: '20000',
  WEB_ORIGIN: 'http://localhost:5173',
  CCD_PLAYER_ACCOUNT: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
  CCD_PLAYER_SIGNING_KEY: 'a'.repeat(64),
  CCD_FACILITATOR_ACCOUNT: '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL',
  CCD_FACILITATOR_SIGNING_KEY: 'b'.repeat(64),
  CCD_PAYMENT_CAP_ATOMIC: '1000000',
  AGENT_URL: 'http://127.0.0.1:8788',
  AGE_MINIMUM_YEARS: '18',
  AGE_IDENTITY_PROVIDERS: '0,1,2,3',
};

function settingsFrom(
  overrides: Record<string, string | undefined>,
): ReturnType<typeof readSettings> {
  const env: Record<string, string | undefined> = { ...COMPLETE, ...overrides };
  return readSettings(env);
}

/** The names a refusal complained about. */
function problemNames(result: ReturnType<typeof readSettings>): readonly string[] {
  return result.outcome === 'invalid'
    ? result.problems.map((problem: Problem) => problem.name)
    : [];
}

describe('the settings only an operator can choose', () => {
  it('reads them when they are given', () => {
    const result = settingsFrom({});

    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') {
      return;
    }
    expect(result.settings.ageMinimumYears).toBe(18);
    expect(result.settings.ageIdentityProviders).toEqual([0, 1, 2, 3]);
  });

  it('refuses to start with no minimum age', () => {
    expect(problemNames(settingsFrom({ AGE_MINIMUM_YEARS: undefined }))).toContain(
      'AGE_MINIMUM_YEARS',
    );
  });

  it('refuses to start with no identity providers', () => {
    expect(problemNames(settingsFrom({ AGE_IDENTITY_PROVIDERS: undefined }))).toContain(
      'AGE_IDENTITY_PROVIDERS',
    );
  });

  it('refuses an empty list of identity providers', () => {
    // A check that accepts no issuer can only ever fail, so this is said once
    // at startup rather than to every player with a valid identity.
    expect(problemNames(settingsFrom({ AGE_IDENTITY_PROVIDERS: '' }))).toContain(
      'AGE_IDENTITY_PROVIDERS',
    );
  });

  it('refuses a list that is not whole numbers', () => {
    for (const given of ['0,x', '0,', '-1', '1.5', 'first', '0 1 2']) {
      expect(problemNames(settingsFrom({ AGE_IDENTITY_PROVIDERS: given }))).toContain(
        'AGE_IDENTITY_PROVIDERS',
      );
    }
  });

  it('accepts a single provider, and tolerates spaces around the commas', () => {
    const result = settingsFrom({ AGE_IDENTITY_PROVIDERS: ' 0 , 2 ' });

    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') {
      return;
    }
    expect(result.settings.ageIdentityProviders).toEqual([0, 2]);
  });

  it('refuses a minimum age that is not a plausible age', () => {
    for (const given of ['0', '121', '-1', '18.5', 'eighteen', '', ' ']) {
      expect(problemNames(settingsFrom({ AGE_MINIMUM_YEARS: given }))).toContain(
        'AGE_MINIMUM_YEARS',
      );
    }
  });

  it('reads an age written in exponent notation, as every other number is', () => {
    // `1e2` is a hundred, and `readNumber` has always accepted it — for this
    // setting and for every other numeric one. Asserted rather than left as a
    // surprise: a probe expected it to be refused and it was not, which is a
    // fact about the shared reader and not about an age.
    const result = settingsFrom({ AGE_MINIMUM_YEARS: '1e2' });

    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') {
      return;
    }
    expect(result.settings.ageMinimumYears).toBe(100);
  });

  it('names the setting and never the value it was given', () => {
    const result = settingsFrom({ AGE_MINIMUM_YEARS: '999' });

    if (result.outcome !== 'invalid') {
      throw new Error('999 years should have been refused');
    }
    // A `Problem` has nowhere to put a value, so this is structural — asserted
    // anyway, because it is the rule the whole config module exists to keep.
    expect(JSON.stringify(result.problems)).not.toContain('999');
  });
});

describe('every limit falls back to a limit', () => {
  it('starts with none of the three limits set', () => {
    const result = settingsFrom({
      AGE_ANCHOR_TIMEOUT_MS: undefined,
      AGE_MAX_CHECKS_IN_FLIGHT: undefined,
      AGE_SESSION_TTL_MS: undefined,
    });

    expect(result.outcome).toBe('ok');
  });

  it('falls back to the finite defaults, and the gate uses the same numbers', () => {
    const result = settingsFrom({});

    if (result.outcome !== 'ok') {
      throw new Error('the complete environment should be valid');
    }
    const { settings } = result;

    expect(settings.ageAnchorTimeoutMs).toBe(30000);
    expect(settings.ageMaxChecksInFlight).toBe(DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT);
    expect(settings.ageSessionTtlMs).toBe(DEFAULT_AGE_SESSION_TTL_MS);
  });

  it('never falls back to no limit', () => {
    const result = settingsFrom({
      AGE_ANCHOR_TIMEOUT_MS: undefined,
      AGE_MAX_CHECKS_IN_FLIGHT: undefined,
      AGE_SESSION_TTL_MS: undefined,
    });

    if (result.outcome !== 'ok') {
      throw new Error('absent limits should be valid');
    }
    // The assertion this requirement exists for. An infinite or zero fallback
    // would be a limit configured away by doing nothing, which is the one case
    // most likely to happen.
    for (const limit of [
      result.settings.ageAnchorTimeoutMs,
      result.settings.ageMaxChecksInFlight,
      result.settings.ageSessionTtlMs,
    ]) {
      expect(Number.isFinite(limit)).toBe(true);
      expect(limit).toBeGreaterThan(0);
    }
  });

  it('refuses a limit set out of range rather than falling back', () => {
    // The failing direction: an out-of-range value must not quietly become the
    // default, or a typo would silently widen a limit.
    expect(problemNames(settingsFrom({ AGE_MAX_CHECKS_IN_FLIGHT: '0' }))).toContain(
      'AGE_MAX_CHECKS_IN_FLIGHT',
    );
    expect(problemNames(settingsFrom({ AGE_MAX_CHECKS_IN_FLIGHT: '1001' }))).toContain(
      'AGE_MAX_CHECKS_IN_FLIGHT',
    );
    expect(problemNames(settingsFrom({ AGE_SESSION_TTL_MS: '999' }))).toContain(
      'AGE_SESSION_TTL_MS',
    );
    expect(problemNames(settingsFrom({ AGE_ANCHOR_TIMEOUT_MS: '0' }))).toContain(
      'AGE_ANCHOR_TIMEOUT_MS',
    );
  });

  it('reads a limit that is given', () => {
    const result = settingsFrom({
      AGE_ANCHOR_TIMEOUT_MS: '5000',
      AGE_MAX_CHECKS_IN_FLIGHT: '3',
      AGE_SESSION_TTL_MS: '60000',
    });

    if (result.outcome !== 'ok') {
      throw new Error('those limits should be valid');
    }
    expect(result.settings.ageAnchorTimeoutMs).toBe(5000);
    expect(result.settings.ageMaxChecksInFlight).toBe(3);
    expect(result.settings.ageSessionTtlMs).toBe(60000);
  });
});

describe('every age setting is written down', () => {
  const NAMES = [
    'AGE_MINIMUM_YEARS',
    'AGE_IDENTITY_PROVIDERS',
    'AGE_ANCHOR_TIMEOUT_MS',
    'AGE_MAX_CHECKS_IN_FLIGHT',
    'AGE_SESSION_TTL_MS',
  ] as const;

  it('appears in the tracked example file, required or not', async () => {
    const example = await readFile(EXAMPLE, 'utf8');

    for (const name of NAMES) {
      expect(example, `${name} must be in .env.example`).toContain(`${name}=`);
    }
  });

  it('is the whole list the server reads, with nothing undocumented', async () => {
    const example = await readFile(EXAMPLE, 'utf8');
    const source = await readFile(fileURLToPath(new URL('./config.ts', import.meta.url)), 'utf8');

    // Every `AGE_*` name the config module reads has to be in the example
    // file. A setting the server reads and nobody wrote down is a setting
    // nobody knows to set.
    const read = new Set([...source.matchAll(/'(AGE_[A-Z_]+)'/g)].map((match) => match[1]));
    expect([...read].sort()).toEqual([...NAMES].sort());
    for (const name of read) {
      expect(example).toContain(`${String(name)}=`);
    }
  });

  it('says in the example file that a limit is optional and finite', async () => {
    const example = await readFile(EXAMPLE, 'utf8');

    // The reasoning, not only the name: the next person to read this file
    // should find out why a missing limit is not no limit.
    expect(example).toContain('must never mean no limit');
  });
});
