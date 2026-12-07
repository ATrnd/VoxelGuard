/**
 * The age lock's own source rules, read as text.
 *
 * Three claims no behavioural test can make: that the stylesheet introduces no
 * colour the other three do not already use, that it declares none of its own
 * figures, and that the lock's modules assemble no markup. The first is
 * decision 8 and is the reason this file exists — `delivery-panel`'s round
 * found that there is no colour variable in this repo to reuse, so "no new
 * colours" has to be a source test over the literals.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import { AGE_LOCK_CSS_VARIABLES, MESSAGES, TEXTS } from './age-lock-maths';

const HERE = fileURLToPath(new URL('.', import.meta.url));

let lockCss = '';
let windowCss = '';
let cardCss = '';
let panelCss = '';
const modules = new Map<string, string>();

/** Comments taken out, so prose cannot satisfy an assertion. */
function stripped(text: string): string {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');
}

/**
 * Every colour literal, normalised the way `delivery-panel.source.test.ts`
 * normalises them: lowercased with whitespace stripped. Byte-exact on the
 * normalised string, so `rgba(62,224,122,0.45)` and `rgb(62 224 122 / 0.45)`
 * are different to this test even though they are the same colour. That is why
 * each literal is copied from the sheet it came from.
 */
function colours(css: string): string[] {
  const matches = withoutComments(css).match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? [];
  return matches.map((colour) => colour.toLowerCase().replaceAll(/\s+/g, ''));
}

/**
 * CSS comments taken out — block comments only, never line comments, since two
 * slashes are half of every URL.
 *
 * The stylesheet's own doc comment names two colour syntaxes as an example, and
 * the first run of the test above duly reported one of them as an invented
 * colour. `service-window` learned the same lesson from the word "three" in
 * prose; it generalises to any sweep over a file, a stylesheet included.
 */
function withoutComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
}

beforeAll(async () => {
  lockCss = await readFile(`${HERE}age-lock.css`, 'utf8');
  windowCss = await readFile(`${HERE}service-window.css`, 'utf8');
  cardCss = await readFile(`${HERE}agent-card.css`, 'utf8');
  panelCss = await readFile(`${HERE}delivery-panel.css`, 'utf8');
  for (const name of ['age-lock.ts', 'age-lock-view.ts', 'age-lock-maths.ts']) {
    modules.set(name, stripped(await readFile(`${HERE}${name}`, 'utf8')));
  }
});

describe('the stylesheet introduces no colour', () => {
  it('finds colours at all, so an empty sweep cannot pass', () => {
    expect(colours(lockCss).length).toBeGreaterThan(5);
  });

  it('uses only colours the window, the card or the panel already uses', () => {
    const known = new Set([...colours(windowCss), ...colours(cardCss), ...colours(panelCss)]);
    const invented = colours(lockCss).filter((colour) => !known.has(colour));
    expect([...new Set(invented)]).toEqual([]);
  });
});

describe('the figures live in the module, not in the sheet', () => {
  it('declares no --vg-al-* of its own', () => {
    expect(withoutComments(lockCss).match(/^\s*--vg-al-[\w-]+\s*:/gm)).toBeNull();
  });

  it('uses exactly the properties the module exports, both ways round', () => {
    const used = new Set(withoutComments(lockCss).match(/--vg-al-[\w-]+/g) ?? []);
    expect([...used].sort()).toEqual(Object.keys(AGE_LOCK_CSS_VARIABLES).sort());
  });
});

describe("the stylesheet spells none of the brief's texts", () => {
  it('has no content: at all, so no sentence can hide in it', () => {
    expect(stripped(lockCss)).not.toMatch(/(^|[;{]|\s)content\s*:/);
  });

  it("carries none of the card's words", () => {
    const body = withoutComments(lockCss).toLowerCase();
    for (const text of [TEXTS.proveLabel, TEXTS.unlockedPill, MESSAGES.unavailable]) {
      expect(body).not.toContain(text.toLowerCase());
    }
  });
});

describe('the lock assembles no markup', () => {
  it('reads its own modules, so an empty sweep cannot pass', () => {
    expect(modules.size).toBe(3);
  });

  it.each([
    ['innerHTML', /\binnerHTML\b/],
    ['outerHTML', /\bouterHTML\b/],
    ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
    ['document.write', /\bdocument\s*\.\s*write(ln)?\s*\(/],
    ['DOMParser', /\bDOMParser\b/],
    ['createContextualFragment', /\bcreateContextualFragment\b/],
    ['eval', /\beval\s*\(/],
    ['new Function', /\bnew\s+Function\s*\(/],
  ] as const)('never uses %s', (_what, pattern) => {
    const offenders = [...modules.entries()]
      .filter(([, body]) => pattern.test(body))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });
});

describe('the lock names no explorer host of its own', () => {
  it('leaves that to the one helper', () => {
    for (const [name, body] of modules) {
      expect(body, name).not.toContain('ccdexplorer');
    }
  });
});

describe('the lock decides nothing in the renderer', () => {
  /**
   * The states and the sentences belong to `age-lock-view.ts`, which is tested
   * without a browser. A renderer that compared an answer or a cause would be
   * a second decision in the one place that needs a DOM to test.
   */
  it('reads no answer and no stop cause in the DOM module', () => {
    const body = modules.get('age-lock.ts') ?? '';
    for (const word of ['proof-declined', 'begin-refused', 'answer ===', 'cause ===']) {
      expect(body, word).not.toContain(word);
    }
  });

  it('spells none of the messages in the DOM module', () => {
    const body = modules.get('age-lock.ts') ?? '';
    for (const text of Object.values<string>(MESSAGES)) {
      expect(body).not.toContain(text);
    }
  });
});
