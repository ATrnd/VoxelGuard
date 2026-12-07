/**
 * That the stylesheet takes its numbers from the module, and that the card
 * stays inside its layer.
 *
 * The other half of the arrangement `service-window.source.test.ts` set up.
 * `agent-card-maths.test.ts` checks that the figures are the brief's; this
 * checks that the CSS cannot disagree with them, and that the card reaches for
 * nothing it is not allowed to.
 *
 * **Why this is not a blanket ban on literals.** Several of the brief's numbers
 * are legitimately other things too: 12 is the tail's inset *and* the panel's
 * padding; 6 is the row slide *and* the corner radius; 16 is the row icon's box
 * *and* a margin. Forbidding those digits would fail on correct CSS and teach
 * us to weaken the test. So the guard is the three parts that do hold.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import { AGENT_CARD_CSS_VARIABLES } from './agent-card-maths';

const STYLESHEET = fileURLToPath(new URL('./agent-card.css', import.meta.url));
const MODULE = fileURLToPath(new URL('./agent-card.ts', import.meta.url));

let css = '';
let module = '';

beforeAll(async () => {
  css = await readFile(STYLESHEET, 'utf8');
  module = await readFile(MODULE, 'utf8');
});

/** A file with its comments taken out, so prose cannot satisfy an assertion. */
function rules(): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
}

function code(): string {
  return module.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');
}

describe('the stylesheet', () => {
  it('declares no card measurement of its own', () => {
    // A hard-coded `--vg-ac-width: 300px` here would pass every other test in
    // the repo and silently outrank the module.
    expect(rules()).not.toMatch(/--vg-ac-[a-z-]+\s*:/);
  });

  it('consumes every measurement the module exports', () => {
    for (const name of Object.keys(AGENT_CARD_CSS_VARIABLES)) {
      expect(rules(), `${name} is exported but never used`).toContain(`var(${name})`);
    }
  });

  it('types none of the figures that could only be the brief’s', () => {
    const body = rules();

    expect(body).not.toContain('300px');
    expect(body).not.toContain('180ms');
    expect(body).not.toContain('300ms');
    expect(body).not.toContain('800ms');
    expect(body).not.toContain('120ms');
  });
});

describe('the card’s layer', () => {
  it('imports no rendering library', () => {
    // Matched as an import specifier rather than as a word: this file's own
    // prose says "three", and so may the module's.
    expect(code()).not.toMatch(/from\s+['"]three/);
    expect(code()).not.toMatch(/import\s+['"]three/);
  });

  it('reaches no service and no scene of its own', () => {
    const body = code();

    expect(body).not.toMatch(/from\s+['"]\.\.\/services/);
    expect(body).not.toMatch(/from\s+['"]\.\.\/scene/);
    expect(body).not.toMatch(/from\s+['"]\.\.\/dev/);
  });

  it('names no agent token address', () => {
    expect(code()).not.toMatch(/JyP9[A-Za-z0-9]+/);
  });

  it('decides no verdict text itself', () => {
    // Every word belongs to the view model. A sentence typed here would be a
    // second place for the brief's wording to live.
    const body = code();

    expect(body).not.toContain('Impostor');
    expect(body).not.toContain('Unknown agent');
    expect(body).not.toContain('UNVERIFIED');
    expect(body).not.toContain('VERIFIED');
    expect(body).not.toContain('EUDemo');
  });

  it('decides no payment or delivery text either', () => {
    // The same rule over the texts 07b added, and over the one brief 10 adds.
    // The renderer places them; it does not know what any of them say.
    const body = code();

    for (const text of [
      'Open report',
      'PAYING',
      'PAYMENT PENDING',
      'PAID',
      'Paying',
      'Check again',
      'Try again',
      'Retry',
      'View payment',
      'waiting for the chain',
      'report delivered',
      "hasn't arrived",
      'getting your report',
      'Payment failed',
      'before paying again',
    ]) {
      expect(body, `${text} is typed into the renderer`).not.toContain(text);
    }
  });

  it('names the explorer host nowhere', () => {
    // One module builds that URL. `explorer-link.test.ts` holds the other half
    // of this over every card module.
    expect(code()).not.toContain('ccdexplorer');
  });

  it('spells no payment text into the stylesheet either', () => {
    // CSS can carry text through `content:`, which would put a brief's word
    // somewhere no view-model test would ever look.
    const body = rules();

    // Matched as its own property, not as a substring: `justify-content:` is
    // ordinary CSS and contains the word. The same shape of mistake as
    // `service-window`'s grep that found "three" in the module's own prose.
    expect(body).not.toMatch(/(^|[;{]|\s)content\s*:/);
    expect(body).not.toContain('ccdexplorer');
  });
});
