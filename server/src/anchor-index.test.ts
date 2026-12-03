/**
 * The index file, including what it must refuse to guess about.
 *
 * Real files in a temporary directory, like `log.test.ts`: the point of this
 * module is the file, and a stand-in for the filesystem would test the
 * stand-in.
 */

import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Anchor } from '@voxel-guard/shared-types';

import { ANCHOR_INDEX_PATH, createAnchorIndex } from './anchor-index.js';

let directory: string;
let path: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'voxel-guard-anchors-'));
  path = join(directory, '.anchors.jsonl');
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

/**
 * The hash and the transaction are deliberately different values, so that a
 * module reading one where it meant the other would fail rather than pass.
 */
function anchor(seq: number, character: string): Anchor {
  return {
    seq,
    hash: `${character.repeat(63)}1`,
    transaction: `${character.repeat(63)}2`,
  };
}

/** Append and insist it worked, so a test reads as what it checks. */
async function appended(index: ReturnType<typeof createAnchorIndex>, value: Anchor): Promise<void> {
  const outcome = await index.append(value);
  if (outcome.outcome !== 'ok') {
    throw new Error(`expected an appended anchor, got ${outcome.outcome}: ${outcome.reason}`);
  }
}

describe('where the index lives', () => {
  it('is derived from the module location, which is what makes it absolute', () => {
    expect(ANCHOR_INDEX_PATH).toBe(fileURLToPath(new URL('../.anchors.jsonl', import.meta.url)));
    expect(isAbsolute(ANCHOR_INDEX_PATH)).toBe(true);
    expect(ANCHOR_INDEX_PATH.endsWith('.anchors.jsonl')).toBe(true);
  });

  it('sits beside the record rather than inside it', () => {
    expect(ANCHOR_INDEX_PATH).not.toBe(fileURLToPath(new URL('../.log.jsonl', import.meta.url)));
  });
});

describe('appending', () => {
  it('answers nothing anchored before anything has been', async () => {
    expect(await createAnchorIndex(path).latest()).toEqual({ outcome: 'ok', value: null });
  });

  it('answers the one anchor it holds', async () => {
    const index = createAnchorIndex(path);
    await appended(index, anchor(4, 'a'));

    expect(await index.latest()).toEqual({ outcome: 'ok', value: anchor(4, 'a') });
  });

  it('answers the newest, and leaves the one before it untouched', async () => {
    const index = createAnchorIndex(path);
    await appended(index, anchor(4, 'a'));
    const first = await readFile(path, 'utf8');

    await appended(index, anchor(9, 'b'));

    expect(await index.latest()).toEqual({ outcome: 'ok', value: anchor(9, 'b') });
    expect(await readFile(path, 'utf8')).toBe(`${first}${JSON.stringify(anchor(9, 'b'))}\n`);
  });

  it('writes one line per anchor, newest last', async () => {
    const index = createAnchorIndex(path);
    for (const [seq, character] of [
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
    ] as const) {
      await appended(index, anchor(seq, character));
    }

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[2] ?? '')).toEqual(anchor(3, 'c'));
  });

  it('keeps every anchor when several are appended at once', async () => {
    const index = createAnchorIndex(path);
    await Promise.all([
      index.append(anchor(1, 'a')),
      index.append(anchor(2, 'b')),
      index.append(anchor(3, 'c')),
      index.append(anchor(4, 'd')),
    ]);

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(4);
    expect(lines.map((line) => (JSON.parse(line) as Anchor).seq).sort()).toEqual([1, 2, 3, 4]);
  });

  it('answers an outage for a file it cannot write', async () => {
    const unwritable = join(directory, 'in-the-way');
    await mkdir(unwritable);

    expect(await createAnchorIndex(unwritable).append(anchor(1, 'a'))).toEqual({
      outcome: 'unavailable',
      reason: 'the anchor index could not be written',
    });
  });
});

describe('an index it cannot read', () => {
  it('answers an outage, and never nothing anchored', async () => {
    // Reading this as "nothing anchored" would report an anchored record as
    // unanchored and quietly give up the one thing the anchor buys.
    const unreadable = join(directory, 'in-the-way');
    await mkdir(unreadable);

    expect(await createAnchorIndex(unreadable).latest()).toEqual({
      outcome: 'unavailable',
      reason: 'the anchor index could not be read',
    });
  });

  it('refuses the whole index over a half-written final line', async () => {
    // What a process dying mid-append leaves behind.
    const index = createAnchorIndex(path);
    await appended(index, anchor(4, 'a'));
    await appendFile(path, '{"seq":9,"hash":"bbbb', 'utf8');

    expect(await index.latest()).toEqual({
      outcome: 'unavailable',
      reason: 'the anchor index could not be read',
    });
  });

  it('refuses rather than answering an older anchor as the latest', async () => {
    // The dangerous case, and the reason a damaged line is an outage rather
    // than a line to stop at: appending rubbish would otherwise hide the newest
    // anchor and leave an older one answering as the latest — which is exactly
    // how a record rewritten after that older position would keep reporting
    // itself anchored.
    const index = createAnchorIndex(path);
    await appended(index, anchor(4, 'a'));
    await appended(index, anchor(9, 'b'));
    await appendFile(path, 'not-an-anchor\n', 'utf8');

    const outcome = await index.latest();

    expect(outcome.outcome).toBe('unavailable');
    expect(outcome).not.toMatchObject({ value: anchor(4, 'a') });
    expect(outcome).not.toMatchObject({ value: anchor(9, 'b') });
  });

  it('refuses a line that parses but is not an anchor', async () => {
    await writeFile(path, `${JSON.stringify({ seq: 1, hash: 'short' })}\n`, 'utf8');

    expect(await createAnchorIndex(path).latest()).toEqual({
      outcome: 'unavailable',
      reason: 'the anchor index could not be read',
    });
  });

  it('refuses a line missing the transaction to go and ask about', async () => {
    // An anchor with no transaction is not an anchor: there would be nothing to
    // read back from the chain, so it could never confirm anything.
    await writeFile(path, `${JSON.stringify({ seq: 1, hash: 'a'.repeat(64) })}\n`, 'utf8');

    expect(await createAnchorIndex(path).latest()).toEqual({
      outcome: 'unavailable',
      reason: 'the anchor index could not be read',
    });
  });

  it('treats a file holding nothing as nothing anchored', async () => {
    await writeFile(path, '', 'utf8');

    expect(await createAnchorIndex(path).latest()).toEqual({ outcome: 'ok', value: null });
  });
});
