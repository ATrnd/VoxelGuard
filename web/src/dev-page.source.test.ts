/**
 * The harness's page, and that it stays a harness's page.
 *
 * `openspec/specs/dev-round-page/spec.md` asks for a page that is not the root
 * URL, shows nothing of the game, and stays empty until the marker asks for the
 * harness. None of that can be imported — `dev.html` is a document and
 * `dev-page.ts` runs on import — so both are read as text, the way
 * `game-page.source.test.ts` reads the game's page.
 *
 * These are the plainness guards that used to point at `index.html`, when the
 * harness shared that page. They moved here with the harness; the page they
 * guard changed, what they guard did not.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const WEB = fileURLToPath(new URL('..', import.meta.url));

async function file(name: string): Promise<string> {
  return readFile(`${WEB}${name}`, 'utf8');
}

describe('dev.html', () => {
  it('exists, so this test is about something', async () => {
    expect(await file('dev.html')).toContain('<!doctype html>');
  });

  it('loads the harness page root and nothing else', async () => {
    const html = await file('dev.html');

    expect(html).toContain('<script type="module" src="/src/dev-page.ts"></script>');
    expect(html).not.toContain('/src/main.ts');
    expect(html).not.toContain('/src/game-page.ts');
  });

  it('stays plain: no chrome, no canvas, no colour', async () => {
    const html = await file('dev.html');

    // The harness mounts into this page. Its spec requires it to look like a
    // harness and nothing more, which starts with the page under it.
    expect(html).not.toContain('<style');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('#14171f');
    expect(html).not.toContain('rel="stylesheet"');
    expect(html).not.toContain('.css');
  });

  it('holds no element for the harness to find, so the page is empty', async () => {
    const html = await file('dev.html');

    // The harness appends an element of its own. An empty body is what makes
    // "without the marker the page stays empty" true by the document rather
    // than by code that could stop doing it.
    expect(html).not.toContain('<div');
  });
});

describe('dev-page.ts', () => {
  it('reaches the harness only behind the development flag', async () => {
    const source = await file('src/dev-page.ts');
    const code = source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');

    expect(code).toContain('import.meta.env.DEV');
    expect(code).toContain("import('./dev/index')");
    // The import is dynamic, so a production build can drop it. A static one
    // would put the harness in the bundle whatever the flag said.
    expect(code).not.toMatch(/^\s*import .* from '\.\/dev/m);
  });

  it('renders nothing of its own', async () => {
    const code = (await file('src/dev-page.ts'))
      .replaceAll(/\/\*[\s\S]*?\*\//g, '')
      .replaceAll(/\/\/.*$/gm, '');

    // No placeholder, no markup, no query string: whether the harness appears
    // is `dev/index.ts`'s decision, and this page has no opinion to disagree.
    expect(code).not.toContain('document');
    expect(code).not.toContain('querySelector');
    expect(code).not.toContain('renderPlaceholder');
    expect(code).not.toContain('location.search');
  });
});

describe("vite's input map", () => {
  it('names every page, so none is dropped from the build', async () => {
    const config = await file('vite.config.ts');

    for (const page of ["'index.html'", "'dev.html'"]) {
      expect(config, `the build must name ${page}`).toContain(page);
    }

    // And no page that no longer exists: the game page is the root document
    // now, so a lingering `game.html` input would fail the build outright.
    expect(config).not.toContain("'game.html'");
  });

  it('pins the dev server and the preview to the one origin', async () => {
    // Comments stripped first, for the reason `game-page.source.test.ts` gives
    // at length: the config's own comment explains that Vite's preview default
    // is 4173 and why that port is refused, and an assertion that the number is
    // absent finds it in the explanation.
    const config = (await file('vite.config.ts'))
      .replaceAll(/\/\*[\s\S]*?\*\//g, '')
      .replaceAll(/\/\/.*$/gm, '');

    // `WEB_ORIGIN` names one origin and the server grants CORS to that string
    // alone, so both servers have to answer on it. A by-hand round against the
    // built pages would otherwise fail on CORS with the port as the only clue.
    // `strictPort` on both turns a clash into a startup error, which is also
    // what stops the two being run at once.
    expect(config).toMatch(/server:\s*\{\s*port:\s*5173,\s*strictPort:\s*true,?\s*\}/);
    expect(config).toMatch(/preview:\s*\{\s*port:\s*5173,\s*strictPort:\s*true,?\s*\}/);
    expect(config).not.toContain('4173');
  });
});
