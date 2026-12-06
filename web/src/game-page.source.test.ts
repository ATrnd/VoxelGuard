/**
 * The game page's own chrome, and that it is the game page's alone.
 *
 * `game.html` cannot be imported, and the four values in it are the one part of
 * the brief that has to be right *before* the first paint — a background
 * applied from a module flashes the browser's white first. So it is read as
 * text, the way `services/wallet.source.test.ts` reads the wallet port.
 *
 * The second half of this file is about `index.html`: the development harness's
 * spec requires its page to stay plain and undecorated, and the cheapest way
 * for that to break is for someone to move this chrome into the document both
 * pages share.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const WEB = fileURLToPath(new URL('..', import.meta.url));

async function page(name: string): Promise<string> {
  return readFile(`${WEB}${name}`, 'utf8');
}

describe('game.html', () => {
  it('exists, so this test is about something', async () => {
    expect(await page('game.html')).toContain('<!doctype html>');
  });

  it("carries the brief's page chrome", async () => {
    const html = await page('game.html');

    for (const value of ['margin: 0', 'height: 100%', 'background: #14171f', 'overflow: hidden']) {
      expect(html, `game.html must set ${value}`).toContain(value);
    }
    // On html, body and the element the view is mounted into — all three, as
    // the brief says, or the page can still scroll or show white at an edge.
    expect(html).toMatch(/html,\s*body,\s*#game\s*\{/);
  });

  it('loads the composition root and nothing else', async () => {
    const html = await page('game.html');

    expect(html).toContain('<script type="module" src="/src/game-page.ts"></script>');
    expect(html).toContain('<div id="game"></div>');
    expect(html).not.toContain('/src/main.ts');
  });

  it('brings in no stylesheet', async () => {
    const html = await page('game.html');

    // `web` does have a stylesheet now — the service window's — but it arrives
    // through `import './service-window.css'`, so Vite bundles and fingerprints
    // it and the page keeps no link of its own. The chrome above stays four
    // lines of page setup, not a design system arriving by the side door, and
    // it stays the only thing that must be right before the first paint.
    expect(html).not.toContain('rel="stylesheet"');
    expect(html).not.toContain('.css');
  });

  it('has no way into the harness', async () => {
    const html = await page('game.html');

    // The harness's spec forbids the real interface reaching it. On this page
    // there is not even a marker to type.
    expect(html).not.toContain('dev-round');
    expect(html).not.toContain('/src/dev');
  });
});

describe('game-page.ts', () => {
  it('opens the service window on the gate’s click', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Read as text for the same reason as the HTML: the composition root runs on
    // import, needs a canvas and three, and building all of that to assert four
    // lines of wiring would test the harness and not the wiring.
    expect(source).toContain('onGateClicked');
    expect(source).toContain('serviceWindow.open()');
  });

  it('makes the gate busy while the window is open, and free again after', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Spec 03b decision 14, and the whole reason the gate has a third state.
    expect(source).toContain("scene.setGateState('service-window-open')");
    expect(source).toContain("scene.setGateState('free')");
  });

  it('only logs the two events, and takes their words from the window’s module', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Decision 10: the round flow, the caption bar and the activity log are all
    // someone else's change. Nothing here may start a round.
    expect(source).toContain('MESSAGES.chose(name)');
    expect(source).toContain('MESSAGES.notAvailable(name)');
    expect(source).not.toContain("setGateState('round-running')");
  });

  it('is the only file where the view and the window meet', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');
    const windowSource = await readFile(`${WEB}src/ui/service-window.ts`, 'utf8');

    expect(source).toContain("from './scene/index'");
    expect(source).toContain("from './ui/service-window'");
    // `eslint.config.mjs:32` enforces this, and this says why it matters: the
    // window must never learn what a camera is. Matched against the import
    // statements rather than the file's text, because the prose says "no three"
    // and a substring check cannot tell the two apart.
    const imports = [...windowSource.matchAll(/^\s*import\s[^\n]*?'([^']+)'/gm)].map(
      (match) => match[1] ?? '',
    );

    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((specifier) => specifier.startsWith('../scene/'))).toStrictEqual([]);
    expect(imports.filter((specifier) => /^three(\/|$)/.test(specifier))).toStrictEqual([]);
  });
});

describe('index.html', () => {
  it('is untouched by the game page', async () => {
    const html = await page('index.html');

    expect(html).toContain('<div id="app"></div>');
    expect(html).toContain('<script type="module" src="/src/main.ts"></script>');
    expect(html).not.toContain('game-page');
    expect(html).not.toContain('game.html');
  });

  it('stays plain: no chrome, no canvas, no colour', async () => {
    const html = await page('index.html');

    // The harness mounts into this page. Its spec requires it to look like a
    // harness and nothing more, which starts with the page under it.
    expect(html).not.toContain('<style');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('#14171f');
  });
});
