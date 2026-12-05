import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AGE_ANCHOR_INDEX_PATH, createAgeAnchorIndex, type AgeAnchor } from './age-anchor-index.js';

const AT = '2026-12-05T10:00:00.000Z';

function anchorAt(index: number): AgeAnchor {
  return {
    transaction: index.toString(16).padStart(64, '0'),
    hash: index.toString(16).padStart(64, 'a'),
    at: AT,
  };
}

describe('where the index lives', () => {
  it('is absolute, and derived from the module rather than the working directory', () => {
    // The hard-won rule the record, the ledger and the record's anchor index
    // all follow: a server restarted from another directory must not start a
    // second index.
    expect(AGE_ANCHOR_INDEX_PATH.startsWith('/')).toBe(true);
    expect(AGE_ANCHOR_INDEX_PATH.endsWith('/.age-anchors.jsonl')).toBe(true);
  });

  it('is not the record own anchor index', async () => {
    const { ANCHOR_INDEX_PATH } = await import('./anchor-index.js');

    // A standing is decided from the record's index alone. An audit anchor is
    // forbidden from entering it, so the two cannot be the same file.
    expect(AGE_ANCHOR_INDEX_PATH).not.toBe(ANCHOR_INDEX_PATH);
  });
});

describe('the age anchor index', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'vg-age-anchor-index-'));
    path = join(directory, '.age-anchors.jsonl');
  });

  afterEach(async () => {
    await chmod(directory, 0o700).catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  });

  it('appends one anchor and reads it back', async () => {
    const index = createAgeAnchorIndex(path);
    const anchor = anchorAt(1);

    expect(await index.append(anchor)).toEqual({ outcome: 'ok', value: anchor });
    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [anchor] });
  });

  it('answers the newest first, and no more than asked for', async () => {
    const index = createAgeAnchorIndex(path);
    for (const n of [1, 2, 3, 4]) {
      await index.append(anchorAt(n));
    }

    const read = await index.recent(2);

    // Newest first is what an operator wants: the anchor just written is the
    // one being looked for.
    expect(read).toEqual({ outcome: 'ok', value: [anchorAt(4), anchorAt(3)] });
  });

  it('asked for none, answers none without reading a thing into it', async () => {
    const index = createAgeAnchorIndex(path);
    await index.append(anchorAt(1));

    expect(await index.recent(0)).toEqual({ outcome: 'ok', value: [] });
  });

  it('writes one line per anchor, appended and never rewritten', async () => {
    const index = createAgeAnchorIndex(path);
    await index.append(anchorAt(1));
    const after = await readFile(path, 'utf8');
    await index.append(anchorAt(2));

    const text = await readFile(path, 'utf8');

    expect(text.startsWith(after)).toBe(true);
    expect(text.trimEnd().split('\n')).toHaveLength(2);
  });
});

describe('the failing directions', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'vg-age-anchor-index-'));
    path = join(directory, '.age-anchors.jsonl');
  });

  afterEach(async () => {
    await chmod(directory, 0o700).catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  });

  it('reads a file that is not there as none written', async () => {
    const index = createAgeAnchorIndex(path);

    // Genuinely nothing, and a true answer about it.
    expect(await index.recent(5)).toEqual({ outcome: 'ok', value: [] });
  });

  it('makes one unparseable line an outage, not a shorter list', async () => {
    await writeFile(path, `${JSON.stringify(anchorAt(1))}\nnot json at all\n`, 'utf8');
    const index = createAgeAnchorIndex(path);

    // Appending rubbish must not be a way to hide the newest anchor behind an
    // older one that still answers.
    expect(await index.recent(5)).toEqual({
      outcome: 'unavailable',
      reason: 'the age anchor index could not be read',
    });
  });

  it('makes a line of the wrong shape an outage too', async () => {
    const wrong = [
      JSON.stringify({ transaction: 'nope', hash: 'a'.repeat(64), at: AT }),
      JSON.stringify({ transaction: '0'.repeat(64), hash: 'a'.repeat(64), at: 'yesterday' }),
      JSON.stringify({ transaction: '0'.repeat(64), at: AT }),
      JSON.stringify([anchorAt(1)]),
    ];

    for (const line of wrong) {
      await writeFile(path, `${line}\n`, 'utf8');
      expect(await createAgeAnchorIndex(path).recent(5)).toEqual({
        outcome: 'unavailable',
        reason: 'the age anchor index could not be read',
      });
    }
  });

  it('skips a blank line rather than calling it an outage', async () => {
    await writeFile(path, `\n${JSON.stringify(anchorAt(1))}\n\n`, 'utf8');

    expect(await createAgeAnchorIndex(path).recent(5)).toEqual({
      outcome: 'ok',
      value: [anchorAt(1)],
    });
  });

  it('answers unavailable when it cannot be written, carrying no system message', async () => {
    // A directory it cannot create into: the append fails, and the reason is
    // ours rather than the operating system's, which can carry a path.
    const index = createAgeAnchorIndex(join(directory, 'locked', '.age-anchors.jsonl'));
    await chmod(directory, 0o500);

    const written = await index.append(anchorAt(1));

    expect(written).toEqual({
      outcome: 'unavailable',
      reason: 'the age anchor index could not be written',
    });
    if (written.outcome !== 'unavailable') {
      throw new Error('it was written after all');
    }
    expect(written.reason).not.toContain(directory);
    expect(written.reason).not.toContain('EACCES');
  });

  it('does not interleave two appends asked for at once', async () => {
    const index = createAgeAnchorIndex(path);

    await Promise.all([1, 2, 3, 4, 5, 6].map(async (n) => index.append(anchorAt(n))));

    const lines = (await readFile(path, 'utf8')).trimEnd().split('\n');

    // Six whole lines, each parsing on its own. A half-written line would make
    // the whole index an outage above.
    expect(lines).toHaveLength(6);
    expect(await index.recent(6)).toMatchObject({ outcome: 'ok' });
  });
});
