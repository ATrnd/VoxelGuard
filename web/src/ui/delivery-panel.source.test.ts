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

import { DELIVERY_PANEL_CSS_VARIABLES, NARROW_BREAKPOINT_PX } from './delivery-panel-maths';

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

/**
 * Download is the server's file, saved by the `content-disposition` header the
 * server already sends. Building it here instead would rename it — and the
 * brief says "named by the server".
 */
describe('the download is the server`s own file', () => {
  it('builds no blob and no object URL', () => {
    const panel = code.get('delivery-panel.ts') ?? '';

    expect(panel).not.toMatch(/createObjectURL/);
    expect(panel).not.toMatch(/new\s+Blob\s*\(/);
  });

  it('sets no download attribute, which is ignored cross-origin anyway', () => {
    const panel = code.get('delivery-panel.ts') ?? '';

    expect(panel).not.toMatch(/\.download\s*=/);
    expect(panel).not.toMatch(/['"]download['"]\s*,/);
  });

  it('names no filename, because the server names it', () => {
    const panel = code.get('delivery-panel.ts') ?? '';

    expect(panel).not.toMatch(/voxel-guard-report/);
    expect(panel).not.toMatch(/\.json['"]\s*[;,)]/);
  });
});

/**
 * The stylesheet's half of the figures rule, and the brief's decision 9: reuse
 * the card's and the window's look, and introduce no new colour.
 */
describe('the panel`s stylesheet', () => {
  let panelCss = '';
  let cardCss = '';
  let windowCss = '';

  beforeAll(async () => {
    panelCss = await readFile(`${HERE}delivery-panel.css`, 'utf8');
    cardCss = await readFile(`${HERE}agent-card.css`, 'utf8');
    windowCss = await readFile(`${HERE}service-window.css`, 'utf8');
  });

  /** Every colour literal in a stylesheet, normalised for comparison. */
  function colours(css: string): string[] {
    const matches = css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? [];

    return matches.map((colour) => colour.toLowerCase().replaceAll(/\s+/g, ''));
  }

  it('declares none of the panel`s own custom properties itself', () => {
    const declarations = panelCss.match(/^\s*--vg-dp-[\w-]+\s*:/gm) ?? [];

    expect(declarations).toEqual([]);
  });

  it('uses every property the figures module exports, and no other --vg-dp-', () => {
    const exported = Object.keys(DELIVERY_PANEL_CSS_VARIABLES).sort();
    const used = [...new Set(panelCss.match(/--vg-dp-[\w-]+/g) ?? [])].sort();

    expect(used).toEqual(exported);
  });

  it('introduces no colour the card`s or the window`s stylesheet does not have', () => {
    const known = new Set([...colours(cardCss), ...colours(windowCss)]);
    const invented = colours(panelCss).filter((colour) => !known.has(colour));

    expect([...new Set(invented)]).toEqual([]);
  });

  it('reads more than one colour, so an empty sweep cannot pass', () => {
    expect(colours(panelCss).length).toBeGreaterThan(5);
  });

  it('pins the breakpoint`s literal, which a media query cannot read from a variable', () => {
    expect(panelCss).toContain(`${String(NARROW_BREAKPOINT_PX)}px`);
    expect(panelCss).toMatch(/@media\s*\(width\s*<\s*900px\)/);
  });

  /**
   * Only the unambiguous figures, which is the lesson `service-window` learned:
   * a blanket ban on the brief's numbers is impossible, because the same number
   * is several different figures. Here **24** is the panel's edge inset and its
   * entrance slide in the module, and in the stylesheet it is also the shadow's
   * blur and the close button's size — both copied from the card, where they
   * mean neither of those things. So 24 is left out and the three figures that
   * can only be the panel's own are asserted.
   */
  it('holds no figure of the module`s that could only be the module`s', () => {
    const rules = panelCss.replaceAll(/\/\*[\s\S]*?\*\//g, '');

    for (const figure of ['440px', '220ms', '150ms', '1500']) {
      expect(rules).not.toContain(figure);
    }
  });
});

/**
 * The column, and the bug a player found by hand.
 *
 * The report body overflowed the panel instead of scrolling, so the text ran
 * past the bottom edge and Download and Finish round could not be reached. The
 * cause was that `.vg-dp__body` — the box the report is rendered into — had
 * **no rule at all**, so the scrolling `.vg-dp__report` inside it was sizing
 * itself against a box with no height of its own rather than against the panel;
 * and a flex item's `min-height` defaults to `auto`, which means "never shrink
 * below your content".
 *
 * These read the stylesheet because that is where the bug was. A browser is
 * still the only thing that can say it scrolls; what a test can hold is that
 * every rule the fix needs is present and that none of them is lost later.
 */
describe('the panel is a fixed-height column', () => {
  let panelCss = '';

  beforeAll(async () => {
    panelCss = await readFile(`${HERE}delivery-panel.css`, 'utf8');
  });

  /**
   * One rule's declarations.
   *
   * Takes the selector's own regular expression rather than a string, because
   * two of the rules below are comma-separated pairs and one is the bare
   * `.vg-dp`, which has to be told apart from `.vg-dp__header` — the `\\s*\\{`
   * is what does that.
   */
  function block(selector: RegExp): string {
    const found = new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`).exec(panelCss);

    return found?.[1] ?? '';
  }

  it('bounds the panel top and bottom, so the column has a height to divide', () => {
    const panel = block(/\.vg-dp/);

    expect(panel).toMatch(/position:\s*fixed/);
    expect(panel).toMatch(/top:\s*var\(--vg-dp-edge\)/);
    expect(panel).toMatch(/bottom:\s*var\(--vg-dp-bottom\)/);
    expect(panel).toMatch(/flex-direction:\s*column/);
  });

  it('keeps the header and the proof block at their own size', () => {
    for (const selector of [/\.vg-dp__header/, /\.vg-dp__proof/]) {
      expect(block(selector), String(selector)).toMatch(/flex:\s*0 0 auto/);
    }
  });

  /**
   * The rule that was missing entirely, and the one `min-height` that fixes it.
   */
  it('gives the body the column`s remaining height, and lets it shrink', () => {
    const body = block(/\.vg-dp__body/);

    expect(body).not.toBe('');
    expect(body).toMatch(/flex:\s*1 1 auto/);
    expect(body).toMatch(/min-height:\s*0/);
    expect(body).toMatch(/flex-direction:\s*column/);
  });

  it('scrolls the report, and only the report', () => {
    const report = block(/\.vg-dp__report/);

    expect(report).toMatch(/flex:\s*1 1 auto/);
    expect(report).toMatch(/min-height:\s*0/);
    expect(report).toMatch(/overflow-y:\s*auto/);
    expect(report).toMatch(/overscroll-behavior:\s*contain/);
    expect(report).toMatch(/touch-action:\s*pan-y/);
  });

  it('keeps the loading and problem bodies scrollable on the same terms', () => {
    const waiting = block(/\.vg-dp__waiting,\s*\.vg-dp__problem/);

    expect(waiting).toMatch(/min-height:\s*0/);
    expect(waiting).toMatch(/overflow-y:\s*auto/);
  });

  it('never lets the footer shrink, which is how the buttons went off screen', () => {
    expect(block(/\.vg-dp__footer/)).toMatch(/flex:\s*0 0 auto/);
    expect(block(/\.vg-dp__actions/)).toMatch(/flex:\s*0 0 auto/);
  });

  it('gives nothing but the report and the waiting lines an overflow of its own', () => {
    // Comments stripped first: a selector captured together with the comment
    // above it is still that selector, and the preceding prose is not part of
    // the claim.
    const rules = panelCss.replaceAll(/\/\*[\s\S]*?\*\//g, '');
    const scrollers = [...rules.matchAll(/([^{}]+)\{[^}]*overflow-y:\s*auto[^}]*\}/g)]
      .map((match) => (match[1] ?? '').replaceAll(/\s+/g, ' ').trim())
      .sort();

    expect(scrollers).toEqual(['.vg-dp__report', '.vg-dp__waiting, .vg-dp__problem']);
  });
});
