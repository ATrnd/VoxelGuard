import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { VIEW_PAYMENT_LABEL, explorerTransactionUrl, isTransactionHash } from './explorer-link';

/** A real one: §4.2's audit anchor, from `docs/handoff/concordium.md`. */
const REAL_HASH = '79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db';

/** The payment from the by-hand round on 2026-12-02, also real. */
const REAL_PAYMENT = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';

describe('explorerTransactionUrl', () => {
  it('builds the testnet explorer address for a real transaction hash', () => {
    expect(explorerTransactionUrl(REAL_HASH)).toBe(
      `https://ccdexplorer.io/testnet/transaction/${REAL_HASH}`,
    );
  });

  it('builds it for a second real hash, so the first is not hard-coded', () => {
    expect(explorerTransactionUrl(REAL_PAYMENT)).toBe(
      `https://ccdexplorer.io/testnet/transaction/${REAL_PAYMENT}`,
    );
  });

  it('lower-cases the hash, so two links to one transaction read alike', () => {
    expect(explorerTransactionUrl(REAL_HASH.toUpperCase())).toBe(
      `https://ccdexplorer.io/testnet/transaction/${REAL_HASH}`,
    );
  });

  // Each of these is a case where a link must not be built. The card shows no
  // link at all rather than one that goes nowhere.
  const refused: readonly (readonly [string, unknown])[] = [
    ['nothing', null],
    ['nothing at all', undefined],
    ['an empty string', ''],
    ['whitespace', '   '],
    ['a hash one character short', REAL_HASH.slice(0, 63)],
    ['a hash one character long', `${REAL_HASH}a`],
    ['a non-hex character', `${REAL_HASH.slice(0, 63)}z`],
    ['a path separator inside it', `${REAL_HASH.slice(0, 32)}/../${REAL_HASH.slice(37)}`],
    ['a hash with a query appended', `${REAL_HASH}?x=1`],
    ['a hash with surrounding whitespace', ` ${REAL_HASH} `],
    ['a whole URL', `https://ccdexplorer.io/testnet/transaction/${REAL_HASH}`],
    ['a number', 1484],
    ['an object', { transaction: REAL_HASH }],
  ];

  it.each(refused)('gives no link for %s', (_what, value) => {
    expect(explorerTransactionUrl(value)).toBeNull();
    expect(isTransactionHash(value)).toBe(false);
  });

  it('accepts exactly what it builds a link for', () => {
    expect(isTransactionHash(REAL_HASH)).toBe(true);
  });

  it('names the label the card shows', () => {
    expect(VIEW_PAYMENT_LABEL).toBe('View payment ↗');
  });
});

describe('the explorer host has one home', () => {
  // The source test behind decision 2 of the brief: one place builds the URL.
  // `service-window` learned that a test grepping for a word finds the word in
  // prose, so this reads the module list rather than any comment in them.
  const otherCardModules: readonly string[] = [
    'agent-card.ts',
    'agent-card-view.ts',
    'agent-card-flow.ts',
    'agent-card-maths.ts',
    'agent-card-verdict.ts',
    'agent-card.css',
    // The age lock joined the list when it started linking a request anchor.
    // A module that names the host and is not on this list is not caught, so
    // the list grows with every new consumer of the helper.
    'age-lock.ts',
    'age-lock-view.ts',
    'age-lock-maths.ts',
    'age-lock.css',
  ];

  it.each(otherCardModules)('%s does not name the explorer host', async (name) => {
    const source = await readFile(new URL(name, import.meta.url), 'utf8');

    expect(source).not.toContain('ccdexplorer');
  });

  it('is named in this module only, and the test knows which', async () => {
    const source = await readFile(new URL('explorer-link.ts', import.meta.url), 'utf8');

    expect(source).toContain('https://ccdexplorer.io');
  });
});
