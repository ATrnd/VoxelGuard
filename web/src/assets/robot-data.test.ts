/**
 * That the copies of the robot and quest-marker data are the brief's own files
 * and not versions of them.
 *
 * `docs/visual-spec/05-robots.md` decision 10 keeps two copies of each file on
 * purpose: `docs/visual-spec/data/` is the source of truth, and
 * `eslint.config.mjs` will not let `web/src` import out of `docs/`. A duplicate
 * nobody watches drifts, so this test is the decision's other half — the same
 * arrangement the gate already has in `torii-boxes.test.ts`.
 *
 * It compares **bytes**, not parsed values. Two files can parse to the same
 * voxels and still disagree about formatting, and formatting is exactly what
 * would change if a tool got hold of one of them — which is why all the paths
 * are exempt from prettier, asserted below so the exemption cannot be removed
 * quietly.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** `web/src/assets/` → the repository root. */
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

/** Each pair is [what it is, the brief's file, the copy the game imports]. */
const PAIRS = [
  ['the robot', `${REPO}docs/visual-spec/data/05-robot.json`, `${REPO}web/src/assets/robot.json`],
  [
    'the quest marker',
    `${REPO}docs/visual-spec/data/05-quest-marker.json`,
    `${REPO}web/src/assets/quest-marker.json`,
  ],
] as const;

describe('the robot data copies', () => {
  for (const [what, source, copy] of PAIRS) {
    it(`${what}: is byte-for-byte identical to the brief's own file`, async () => {
      const [sourceBytes, copyBytes] = await Promise.all([readFile(source), readFile(copy)]);

      expect(copyBytes.equals(sourceBytes)).toBe(true);
      // Named, so a failure says which comparison was being made and the size
      // tells whether a reformat or an edit is the likely cause.
      expect(copyBytes.byteLength).toBe(sourceBytes.byteLength);
    });

    it(`${what}: would notice a single changed byte`, async () => {
      const sourceBytes = await readFile(source);
      const altered = Buffer.from(sourceBytes);
      const first = altered[0];

      expect(first).toBeDefined();
      // The failing direction, on a scratch copy rather than on either file: a
      // comparison that cannot fail proves nothing about the one that passed.
      altered[0] = (first ?? 0) ^ 0xff;
      expect(altered.equals(sourceBytes)).toBe(false);
    });
  }

  it('is exempt from prettier at every path, which is why the bytes can match', async () => {
    const ignore = await readFile(`${REPO}.prettierignore`, 'utf8');

    // Prettier would rewrite all of these without changing a single value.
    // Formatting one side of a byte-for-byte pair breaks the pair, so both
    // sides of both pairs are listed.
    expect(ignore).toContain('docs/visual-spec/data/');
    expect(ignore).toContain('web/src/assets/robot.json');
    expect(ignore).toContain('web/src/assets/quest-marker.json');
  });
});
