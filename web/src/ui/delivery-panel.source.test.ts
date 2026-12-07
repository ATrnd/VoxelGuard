/**
 * That nothing in the `ui` layer can turn a string into markup.
 *
 * This is the guard the delivery panel's safety actually rests on. The panel
 * renders a report that came from the selling agent, and the brief's decision 3
 * says it is never handed to `innerHTML`. A behavioural test can only prove
 * that the renderer we wrote is safe; this proves there is no *other* way for a
 * string to become nodes anywhere a report could reach.
 *
 * **It is in two halves, because the layer is not uniform.** The panel's own
 * modules — the ones report content flows through — may use none of these APIs
 * at all. The rest of the layer has exactly three uses of `innerHTML` that
 * predate this change: `agent-card.ts:93` and `service-window.ts:93,110` parse
 * **repo-authored** markup, the brief's own SVG icons and the card's template,
 * into a detached `<template>`. No report ever reaches them. So the second half
 * pins that set: a fourth use anywhere in the layer fails, which is the
 * property worth having — the dangerous version of this mistake is somebody
 * adding a convenience helper next door and the panel reaching for it.
 *
 * **Matching a property, not a word.** `service-window` learned that a source
 * test grepping for a bare word finds the word in prose — its check that the
 * window imports no `three` failed on a comment saying "no three". These
 * modules explain at length why no markup is assembled, so the words are all
 * over them: comments are stripped first, and what is matched is the shape a
 * use would actually take.
 */

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

const HERE = fileURLToPath(new URL('.', import.meta.url));

/** Every module in the layer, with its comments taken out. */
const code = new Map<string, string>();

/** A file with its comments taken out, so prose cannot satisfy an assertion. */
function stripped(text: string): string {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');
}

beforeAll(async () => {
  const names = (await readdir(HERE)).filter(
    (name) => name.endsWith('.ts') && !name.endsWith('.test.ts'),
  );

  for (const name of names) {
    code.set(name, stripped(await readFile(`${HERE}${name}`, 'utf8')));
  }
});

/** Each of these takes a string and parses it as markup, or runs it. */
const DANGEROUS = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*\.\s*write(ln)?\s*\(/],
  ['DOMParser', /\bDOMParser\b/],
  ['createContextualFragment', /\bcreateContextualFragment\b/],
  ['srcdoc', /\bsrcdoc\b/],
  ['eval', /\beval\s*\(/],
  ['new Function', /\bnew\s+Function\s*\(/],
] as const;

function panelModules(): readonly [string, string][] {
  return [...code.entries()].filter(([name]) => name.startsWith('delivery-panel'));
}

describe('the delivery panel assembles no markup', () => {
  it('reads the panel`s modules, so an empty sweep cannot pass', () => {
    expect(code.size).toBeGreaterThan(5);
    expect(panelModules().map(([name]) => name)).toContain('delivery-panel-markdown.ts');
  });

  it.each(DANGEROUS)('never uses %s', (_what, pattern) => {
    const offenders = panelModules()
      .filter(([, body]) => pattern.test(body))
      .map(([name]) => name);

    expect(offenders).toEqual([]);
  });
});

describe('and nothing new in the layer does either', () => {
  it('has innerHTML in exactly the two modules that parse their own markup', () => {
    const offenders = [...code.entries()]
      .filter(([, body]) => /\binnerHTML\b/.test(body))
      .map(([name]) => name)
      .sort();

    expect(offenders).toEqual(['agent-card.ts', 'service-window.ts']);
  });

  it('assigns it only into a detached template, never into a node on the page', () => {
    for (const name of ['agent-card.ts', 'service-window.ts']) {
      const body = code.get(name) ?? '';
      const assignments = body.match(/[A-Za-z_$][\w$]*\s*\.\s*innerHTML\s*=/g) ?? [];

      expect(assignments.length).toBeGreaterThan(0);
      for (const assignment of assignments) {
        expect(assignment).toMatch(/^template\s*\.\s*innerHTML\s*=$/);
      }
    }
  });

  it.each(DANGEROUS.filter(([what]) => what !== 'innerHTML'))(
    'has no %s anywhere in the layer',
    (_what, pattern) => {
      const offenders = [...code.entries()]
        .filter(([, body]) => pattern.test(body))
        .map(([name]) => name);

      expect(offenders).toEqual([]);
    },
  );
});

describe('the renderer is the only thing that draws report content', () => {
  it('builds its nodes with createElement and text, in one module', () => {
    const renderer = code.get('delivery-panel-markdown.ts') ?? '';

    expect(renderer).toMatch(/createElement\(/);
    expect(renderer).toMatch(/createTextNode\(/);
    expect(renderer).toMatch(/textContent\s*=/);
  });

  it('creates no element that could carry a target or run anything', () => {
    const renderer = code.get('delivery-panel-markdown.ts') ?? '';

    for (const tag of ['a', 'img', 'script', 'iframe', 'object', 'embed', 'link', 'style']) {
      expect(renderer).not.toMatch(new RegExp(`createElement\\(\\s*['"\`]${tag}['"\`]`, 'i'));
    }
  });

  it('sets no attribute on anything it builds, so no handler can be attached', () => {
    const renderer = code.get('delivery-panel-markdown.ts') ?? '';

    expect(renderer).not.toMatch(/setAttribute\(/);
    expect(renderer).not.toMatch(/\.(src|href|onclick|onerror)\s*=/);
  });
});
