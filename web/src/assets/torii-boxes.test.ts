/**
 * That the copy of the gate's box data is the brief's file and not a version
 * of it.
 *
 * `docs/visual-spec/03-torii-gate.md` decision 1 keeps two copies of this file
 * on purpose: `docs/visual-spec/data/` is the source of truth, and
 * `eslint.config.mjs` will not let `web/src` import out of `docs/`. A duplicate
 * nobody watches drifts, so this test is the decision's other half.
 *
 * It compares **bytes**, not parsed values. Two files can parse to the same
 * boxes and still disagree about formatting, and formatting is exactly what
 * would change if a tool got hold of one of them — which is why both paths are
 * exempt from prettier, asserted below so the exemption cannot be removed
 * quietly.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** `web/src/assets/` → the repository root. */
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

const SOURCE = `${REPO}docs/visual-spec/data/03-torii-boxes.json`;
const COPY = `${REPO}web/src/assets/torii-boxes.json`;

describe('the gate data copy', () => {
  it("is byte-for-byte identical to the brief's own file", async () => {
    const [source, copy] = await Promise.all([readFile(SOURCE), readFile(COPY)]);

    expect(copy.equals(source)).toBe(true);
    // Named, so a failure says which comparison was being made and the size
    // tells whether a reformat or an edit is the likely cause.
    expect(copy.byteLength).toBe(source.byteLength);
  });

  it('would notice a single changed byte', async () => {
    const source = await readFile(SOURCE);
    const altered = Buffer.from(source);
    const first = altered[0];

    expect(first).toBeDefined();
    // The failing direction, on a scratch copy rather than on either file: a
    // comparison that cannot fail proves nothing about the one that passed.
    altered[0] = (first ?? 0) ^ 0xff;
    expect(altered.equals(source)).toBe(false);
  });

  it('is exempt from prettier at both paths, which is why the bytes can match', async () => {
    const ignore = await readFile(`${REPO}.prettierignore`, 'utf8');

    // Prettier rewrites this file from 39,187 bytes to 34,655 without changing
    // a single value. Formatting one side of a byte-for-byte pair breaks the
    // pair, so both sides are listed.
    expect(ignore).toContain('docs/visual-spec/data/');
    expect(ignore).toContain('web/src/assets/torii-boxes.json');
  });
});
