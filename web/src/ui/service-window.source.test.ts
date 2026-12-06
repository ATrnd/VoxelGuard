/**
 * That the stylesheet takes its numbers from the module and types none of them.
 *
 * The other half of decision 13. `service-window-maths.test.ts` checks that the
 * figures are the brief's; this checks that the CSS cannot disagree with them.
 *
 * **Why this is not a blanket ban on literals.** Several of the brief's numbers
 * are also, legitimately, other things: 16 is the edge padding *and* the header
 * gap and the card's padding; 8 is the entrance lift *and* a border radius; 0.6
 * is the dim *and* the coming-soon fade; 1 is the reduced-motion duration *and*
 * every hairline border. Forbidding those digits outright would fail on correct
 * CSS and teach us to weaken the test. So the guard is made of three parts that
 * do hold:
 *
 * 1. the stylesheet declares no `--vg-sw-*` of its own, so every one it uses can
 *    only have come from the module;
 * 2. every property the module exports is actually consumed, so none is dead
 *    and quietly replaced by a literal;
 * 3. the figures that are unambiguous — 860, 92%, 140px, 220ms, 0.96 and the
 *    entrance curve — appear nowhere in the file.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import { ONE_COLUMN_BREAKPOINT_PX, SERVICE_WINDOW_CSS_VARIABLES } from './service-window-maths';

const STYLESHEET = fileURLToPath(new URL('./service-window.css', import.meta.url));

let css = '';

beforeAll(async () => {
  css = await readFile(STYLESHEET, 'utf8');
});

/** The file with its comments taken out, so prose cannot satisfy an assertion. */
function rules(): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
}

describe('the stylesheet', () => {
  it('declares no window measurement of its own', () => {
    // The assertion decision 13 asks for in its last line: a hard-coded
    // `--vg-sw-max-width: 860px` here would pass every other test in the repo
    // and silently outrank the module.
    expect(rules()).not.toMatch(/--vg-sw-[a-z-]+\s*:/);
  });

  it('consumes every measurement the module exports', () => {
    for (const name of Object.keys(SERVICE_WINDOW_CSS_VARIABLES)) {
      expect(rules(), `${name} is exported but never used`).toContain(`var(${name})`);
    }
  });

  it('types none of the figures that could only be the brief’s', () => {
    const body = rules();

    expect(body).not.toContain('860');
    expect(body).not.toContain('92%');
    expect(body).not.toContain('140px');
    expect(body).not.toContain('220ms');
    expect(body).not.toContain('0.96');
    expect(body).not.toContain('cubic-bezier');
  });

  it('stacks the cards at the module’s breakpoint, the one var() cannot reach', () => {
    // `@media (max-width: var(--x))` is not valid CSS, so this literal is
    // unavoidable — which is exactly why it is pinned here.
    expect(rules()).toContain(`@media (max-width: ${String(ONE_COLUMN_BREAKPOINT_PX)}px)`);
    expect(ONE_COLUMN_BREAKPOINT_PX).toBe(760);
  });

  it('has exactly one width breakpoint, so a second could not disagree', () => {
    const queries = rules().match(/@media\s*\(\s*max-width:\s*\d+px\s*\)/g) ?? [];

    expect(queries).toHaveLength(1);
  });

  it('keeps the scanlines from taking the pointer', () => {
    // The brief says so outright, and it is the kind of thing only a hover test
    // in a browser would otherwise catch: a full-card overlay that accepts the
    // pointer swallows the click the whole window exists for.
    expect(rules()).toMatch(/\.vg-sw-card::after\s*\{[^}]*pointer-events:\s*none/);
  });

  it('answers reduced motion with the module’s own duration', () => {
    expect(rules()).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(rules()).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*var\(--vg-sw-reduced-motion-ms\)/,
    );
  });

  it('gives the coming-soon hover no green glow', () => {
    // Decision 8. The prototype's green glow there was an unintended cascade,
    // so the rule that overrides it is the whole point of the selector.
    expect(rules()).toMatch(/\.vg-sw-card--coming-soon:hover\s*\{/);
  });
});

describe('the window module', () => {
  it('writes the module’s properties onto the element rather than naming them', async () => {
    const source = await readFile(
      fileURLToPath(new URL('./service-window.ts', import.meta.url)),
      'utf8',
    );

    // The one place the two halves meet. If this loop were replaced by a list
    // of `setProperty` calls, a new figure could be added to the module and
    // never reach the CSS.
    expect(source).toContain('Object.entries(SERVICE_WINDOW_CSS_VARIABLES)');
    expect(source).toContain('next.style.setProperty(name, value)');
  });

  it('self-hosts all four font faces and reaches for no CDN', async () => {
    const source = await readFile(
      fileURLToPath(new URL('./service-window.ts', import.meta.url)),
      'utf8',
    );

    // Decision 11: JetBrains Mono 400 and 700, Inter 400 and 600, from the
    // packaged open-licence releases.
    expect(source).toContain("import '@fontsource/jetbrains-mono/400.css'");
    expect(source).toContain("import '@fontsource/jetbrains-mono/700.css'");
    expect(source).toContain("import '@fontsource/inter/400.css'");
    expect(source).toContain("import '@fontsource/inter/600.css'");
    expect(source).not.toContain('fonts.googleapis.com');
    expect(source).not.toContain('fonts.gstatic.com');
    expect(css).not.toContain('fonts.googleapis.com');
    expect(css).not.toContain('@import url(');
  });
});
