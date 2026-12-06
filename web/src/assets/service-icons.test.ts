/**
 * That the copies of the four service icons are the brief's files and not
 * versions of them.
 *
 * The same decision as the gate's box data, for the same reason:
 * `docs/visual-spec/data/` is the source of truth and `eslint.config.mjs` will
 * not let `web/src` import out of `docs/`, so a copy is the only way and a
 * duplicate nobody watches drifts. See `torii-boxes.test.ts`.
 *
 * Unlike that pair, these need no prettier exemption — prettier has no SVG
 * parser, so `prettier --check .` does not touch them. That is asserted below,
 * because the day prettier learns SVG is the day these bytes move.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  SERVICE_ICONS,
  SERVICE_ICON_NAMES,
  SERVICE_ICON_PATH_COUNTS,
  SERVICE_ICON_STROKE_WIDTH,
  SERVICE_ICON_VIEW_BOX,
  type ServiceIconName,
} from './service-icons';

/** `web/src/assets/` → the repository root. */
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

const sourcePath = (name: ServiceIconName): string =>
  `${REPO}docs/visual-spec/data/service-${name}.svg`;
const copyPath = (name: ServiceIconName): string => `${REPO}web/src/assets/service-${name}.svg`;

describe('the service icon copies', () => {
  it.each(SERVICE_ICON_NAMES)("%s is byte-for-byte the brief's own file", async (name) => {
    const [source, copy] = await Promise.all([
      readFile(sourcePath(name)),
      readFile(copyPath(name)),
    ]);

    expect(copy.equals(source)).toBe(true);
    expect(copy.byteLength).toBe(source.byteLength);
  });

  it('would notice a single changed byte', async () => {
    const source = await readFile(sourcePath('data'));
    const altered = Buffer.from(source);
    const first = altered[0];

    expect(first).toBeDefined();
    // The failing direction, on a scratch copy rather than on either file: a
    // comparison that cannot fail proves nothing about the one that passed.
    altered[0] = (first ?? 0) ^ 0xff;
    expect(altered.equals(source)).toBe(false);
  });

  it('is what the module serves, so the import cannot drift from the file', async () => {
    const copy = await readFile(copyPath('travel'), 'utf8');

    expect(SERVICE_ICONS.travel).toBe(copy);
  });

  it('has no prettier exemption, because prettier cannot parse SVG', async () => {
    const ignore = await readFile(`${REPO}.prettierignore`, 'utf8');

    // Deliberately absent, unlike `web/src/assets/torii-boxes.json`. If prettier
    // ever gains an SVG parser this test is the reminder that these four need
    // the same protection the JSON pair has.
    expect(ignore).not.toContain('service-age.svg');
    expect(ignore).toContain('web/src/assets/torii-boxes.json');
  });
});

describe('each service icon', () => {
  it.each(SERVICE_ICON_NAMES)('%s is drawn in the brief’s 24-unit square', (name) => {
    expect(SERVICE_ICONS[name]).toContain(`viewBox="${SERVICE_ICON_VIEW_BOX}"`);
  });

  it.each(SERVICE_ICON_NAMES)('%s carries its stroke on the root, not on the paths', (name) => {
    const markup = SERVICE_ICONS[name];
    const root = markup.slice(0, markup.indexOf('>') + 1);

    // The paths inherit every one of these. A copy that moved them onto the
    // paths would still look right and would break the moment one is reused.
    expect(root).toContain(`stroke-width="${SERVICE_ICON_STROKE_WIDTH}"`);
    expect(root).toContain('fill="none"');
    expect(root).toContain('stroke="currentColor"');
    expect(root).toContain('stroke-linecap="round"');
    expect(root).toContain('stroke-linejoin="round"');
  });

  it.each(SERVICE_ICON_NAMES)('%s has no presentation attribute on any path', (name) => {
    const paths = SERVICE_ICONS[name].match(/<path[^>]*>/g) ?? [];

    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect(path).toMatch(/^<path d="[^"]+"\s*\/>$/);
    }
  });

  it.each(SERVICE_ICON_NAMES)('%s is made of the paths the brief drew', (name) => {
    const paths = SERVICE_ICONS[name].match(/<path[^>]*>/g) ?? [];

    expect(paths).toHaveLength(SERVICE_ICON_PATH_COUNTS[name]);
  });

  it('draws the padlocked ID card for the age-restricted shop', () => {
    // Brief decision 4: the card keeps the coming-soon look in this change, but
    // its icon is already the one the age lock will reuse. The ID card is the
    // wide box, the padlock the small box with the shackle arc above it.
    expect(SERVICE_ICONS.age).toContain('d="M3 6h18v12H3z"');
    expect(SERVICE_ICONS.age).toContain('d="M15 13h4v4h-4z"');
    expect(SERVICE_ICONS.age).toContain('d="M15.8 13v-1.2a1.2 1.2 0 0 1 2.4 0V13"');
  });
});
