/**
 * The bytes, including the lengths they must not exceed and the things they
 * must never contain.
 *
 * No files and no node: this module is pure, so the tests are too.
 */

import { describe, expect, it } from 'vitest';

import type { AnchorFacts } from '@voxel-guard/shared-types';

import { ANCHOR_VERSION, MAX_REGISTER_DATA_BYTES, anchorBytes, factsFrom } from './anchor-bytes.js';

/** A hash as the record stores one: 64 lowercase hex. */
function hashOf(character: string): string {
  return character.repeat(64);
}

function facts(part: Partial<AnchorFacts> = {}): AnchorFacts {
  return { version: 1, seq: 42, hash: hashOf('9'), previous: null, ...part };
}

/** Build and insist it worked, so a test reads as what it checks. */
function built(from: AnchorFacts): Uint8Array {
  const outcome = anchorBytes(from);
  if (outcome.outcome !== 'ok') {
    throw new Error(`expected bytes, got ${outcome.outcome}: ${outcome.reason}`);
  }
  return outcome.value;
}

function text(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

describe('the spelling on chain', () => {
  it('writes the keys in one fixed order, so the bytes can be recomputed', () => {
    const bytes = built(facts({ seq: 42, hash: hashOf('9'), previous: hashOf('2') }));

    expect(text(bytes)).toBe(`{"v":1,"seq":42,"hash":"${hashOf('9')}","prev":"${hashOf('2')}"}`);
  });

  it('omits the predecessor rather than writing a null for the first anchor', () => {
    const bytes = built(facts({ seq: 1, previous: null }));

    expect(text(bytes)).toBe(`{"v":1,"seq":1,"hash":"${hashOf('9')}"}`);
    expect(text(bytes)).not.toContain('null');
    expect(text(bytes)).not.toContain('prev');
  });

  it('gives byte-for-byte identical bytes for the same facts', () => {
    const once = built(facts({ previous: hashOf('2') }));
    const twice = built(facts({ previous: hashOf('2') }));

    expect([...once]).toEqual([...twice]);
  });
});

describe('what must fit in one transaction', () => {
  it('is 167 bytes with a predecessor, and 89 without', () => {
    // Pinned as literals rather than computed, so that a change to the format
    // has to come here and be looked at against the 256-byte limit. A
    // five-digit position covers more entries than this record will ever hold;
    // seven digits would be 169, which also fits.
    const withPredecessor = built(facts({ seq: 99_999, previous: hashOf('2') }));
    const first = built(facts({ seq: 1, previous: null }));

    expect(withPredecessor.byteLength).toBe(167);
    expect(first.byteLength).toBe(89);
    expect(MAX_REGISTER_DATA_BYTES).toBe(256);
    expect(withPredecessor.byteLength).toBeLessThan(MAX_REGISTER_DATA_BYTES);
  });

  it('still fits if the record ever reaches seven digits of entries', () => {
    expect(built(facts({ seq: 9_999_999, previous: hashOf('2') })).byteLength).toBe(169);
  });

  it('refuses bytes that would not fit, rather than letting the chain decide', () => {
    // Nothing the server builds reaches this length; the guard is here so that
    // if the format ever grows past the limit it is refused in our words,
    // before a node is asked, rather than throwing from inside the SDK.
    const outcome = anchorBytes(facts({ hash: 'f'.repeat(300) }));

    expect(outcome).toEqual({
      outcome: 'refused',
      reason: 'the anchor would not fit in one transaction',
    });
  });
});

describe('what an anchor never carries', () => {
  it('names no order reference, even when the record is full of them', () => {
    // The anchored hash already commits to every entry up to its position,
    // order references included. Naming one would add nothing a reader could
    // not check against the record, and would spend the only protection a
    // delivery reference has by putting it on a public, permanent chain.
    const order = 'ord-20261202-143055-a7k3m9x2qp';
    const bytes = built(facts({ seq: 7, previous: hashOf('2') }));

    expect(text(bytes)).not.toContain(order);
    expect(text(bytes)).not.toContain('ord-');
    expect(text(bytes)).not.toContain('order');
  });

  it('has nowhere an order reference could be put', () => {
    // Not a matter of remembering to leave it out: there is no such field.
    const everything: AnchorFacts = facts({ previous: hashOf('2') });

    expect(Object.keys(everything)).toEqual(['version', 'seq', 'hash', 'previous']);
    expect(Object.keys(JSON.parse(text(built(everything))) as object)).toEqual([
      'v',
      'seq',
      'hash',
      'prev',
    ]);
  });
});

describe('reading bytes back off the chain', () => {
  it('reads back exactly what was written, predecessor and all', () => {
    const original = facts({ seq: 42, hash: hashOf('9'), previous: hashOf('2') });

    expect(factsFrom(built(original))).toEqual({ outcome: 'ok', value: original });
  });

  it('reads a first anchor back with no predecessor', () => {
    const original = facts({ seq: 1, previous: null });

    expect(factsFrom(built(original))).toEqual({ outcome: 'ok', value: original });
  });

  const notAnAnchor = { outcome: 'unreadable', reason: 'the registered data is not an anchor' };

  it('refuses data that is not JSON at all', () => {
    expect(factsFrom(new TextEncoder().encode('hello'))).toEqual(notAnAnchor);
  });

  it('refuses bytes that are not even text', () => {
    expect(factsFrom(new Uint8Array([0xff, 0xfe, 0xfd]))).toEqual(notAnAnchor);
  });

  it('refuses JSON that is not an object', () => {
    expect(factsFrom(new TextEncoder().encode('[1,2,3]'))).toEqual(notAnAnchor);
    expect(factsFrom(new TextEncoder().encode('"an anchor"'))).toEqual(notAnAnchor);
    expect(factsFrom(new TextEncoder().encode('null'))).toEqual(notAnAnchor);
  });

  it('refuses another version, rather than guessing what it meant', () => {
    const bytes = new TextEncoder().encode(`{"v":2,"seq":1,"hash":"${hashOf('9')}"}`);

    expect(factsFrom(bytes)).toEqual(notAnAnchor);
    expect(ANCHOR_VERSION).toBe(1);
  });

  it('refuses a missing field', () => {
    expect(factsFrom(new TextEncoder().encode(`{"v":1,"hash":"${hashOf('9')}"}`))).toEqual(
      notAnAnchor,
    );
    expect(factsFrom(new TextEncoder().encode('{"v":1,"seq":1}'))).toEqual(notAnAnchor);
    expect(factsFrom(new TextEncoder().encode(`{"seq":1,"hash":"${hashOf('9')}"}`))).toEqual(
      notAnAnchor,
    );
  });

  it('refuses an unknown field rather than ignoring it', () => {
    // Bytes carrying a field this module does not understand were written by
    // something that knew more than it does. Ignoring the field would read
    // somebody else's data as one of ours.
    const bytes = new TextEncoder().encode(
      `{"v":1,"seq":1,"hash":"${hashOf('9')}","order":"ord-1"}`,
    );

    expect(factsFrom(bytes)).toEqual(notAnAnchor);
  });

  it('refuses a hash that is not one', () => {
    // `hashOf('a').toUpperCase()` and not `hashOf('9')`: a string of digits
    // uppercases to itself, so that case would have proved nothing.
    for (const hash of ['', 'abc', hashOf('a').toUpperCase(), `${hashOf('9')}0`, 'z'.repeat(64)]) {
      expect(factsFrom(new TextEncoder().encode(`{"v":1,"seq":1,"hash":"${hash}"}`))).toEqual(
        notAnAnchor,
      );
    }
  });

  it('refuses a position that is not a place in the record', () => {
    for (const seq of ['0', '-1', '1.5', '"1"', 'null']) {
      expect(
        factsFrom(new TextEncoder().encode(`{"v":1,"seq":${seq},"hash":"${hashOf('9')}"}`)),
      ).toEqual(notAnAnchor);
    }
  });

  it('refuses a predecessor that is present but not a hash', () => {
    const bytes = new TextEncoder().encode(`{"v":1,"seq":1,"hash":"${hashOf('9')}","prev":null}`);

    expect(factsFrom(bytes)).toEqual(notAnAnchor);
  });
});
