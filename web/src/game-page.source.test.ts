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

    // `web` has no stylesheet, on purpose. The chrome above is four lines of
    // page setup, not a design system arriving by the side door.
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
