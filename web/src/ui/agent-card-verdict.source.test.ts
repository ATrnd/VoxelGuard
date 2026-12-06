/**
 * That the card decides a verdict's face without reading a role.
 *
 * `agents`' requirement "The reveal needs no role" is a rule about how a look
 * is chosen, and the card shows the same three faces as the robot. An equality
 * assertion over the reveal table would stay green right up to the day somebody
 * reached for `result.role` and happened to get the same answer — so this reads
 * the module as text instead, which is the pattern `cast.source.test.ts`
 * established.
 *
 * **Matching a property, not a word.** `service-window` learned that a source
 * test grepping for a bare word finds the word in prose: its check that the
 * window imports no `three` failed on a comment saying "no three". This file's
 * own module explains at length why no role is read, so the word is all over
 * it. These assertions match the shapes a read would actually take.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

const MODULE = fileURLToPath(new URL('./agent-card-verdict.ts', import.meta.url));
const VIEW = fileURLToPath(new URL('./agent-card-view.ts', import.meta.url));

let source = '';
let view = '';

beforeAll(async () => {
  source = await readFile(MODULE, 'utf8');
  view = await readFile(VIEW, 'utf8');
});

/** A file with its comments taken out, so prose cannot satisfy an assertion. */
function stripped(text: string): string {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');
}

function code(): string {
  return stripped(source);
}

describe('the verdict mapping', () => {
  it('reads no role from anything, by property or by index', () => {
    const body = code();

    expect(body).not.toMatch(/\.role\b/);
    expect(body).not.toMatch(/\[\s*['"`]role['"`]\s*\]/);
    expect(body).not.toMatch(/\brole\s*:/);
    // Destructuring one out of an answer would be the quiet way to do it.
    expect(body).not.toMatch(/\{[^}]*\brole\b[^}]*\}\s*=/);
  });

  it('names none of the three roles at all, once the prose is gone', () => {
    const body = code();

    for (const word of ['legit', 'villain', 'stranger']) {
      expect(body, `${word} appears in the code, not only in a comment`).not.toContain(word);
    }
  });

  it('does read the two things it is allowed to', () => {
    // The counterpart assertion: a test that only forbids could be satisfied by
    // a module that decides nothing at all.
    const body = code();

    expect(body).toMatch(/\bclaimed\b/);
    expect(body).toMatch(/\boutcome\b/);
  });
});

describe('the view model', () => {
  it('reads no role either, by property or by index', () => {
    const body = stripped(view);

    expect(body).not.toMatch(/\.role\b/);
    expect(body).not.toMatch(/\[\s*['"`]role['"`]\s*\]/);
  });

  it('never asks what kind an agent is in order to price it', () => {
    // Decision 14 gives each agent its own offer, and the whole of "never a
    // role check" is that the offer arrives attached to the agent. A module
    // that reached for a kind here would price by role in all but name.
    const body = stripped(view);

    for (const kind of ['legit', 'disguised', 'claims-nothing', 'CastKind', 'castOfferFor']) {
      expect(body, `${kind} must not appear in the view model`).not.toContain(kind);
    }
  });

  it('takes the offer it is handed', () => {
    expect(stripped(view)).toMatch(/input\.offer/);
  });
});
