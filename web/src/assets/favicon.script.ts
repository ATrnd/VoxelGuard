/**
 * Writes `web/public/favicon.svg` from the gate's box list.
 *
 * Run it with `npm run favicon -w web`. It holds no shape of its own: every
 * decision about what the icon looks like is in `favicon-icon.ts`, which is
 * tested, and `favicon-icon.test.ts` asserts the committed file still matches
 * what this writes. So the icon is regenerated rather than maintained — if the
 * gate's data file changes, run this and commit what it produces.
 *
 * Named `.script.ts` and run through tsx, as `server`'s scripts are.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildFaviconSvg } from './favicon-icon';
import { TORII_GATE } from './torii';

const DESTINATION = fileURLToPath(new URL('../../public/favicon.svg', import.meta.url));

mkdirSync(dirname(DESTINATION), { recursive: true });
writeFileSync(DESTINATION, buildFaviconSvg(TORII_GATE.boxes), 'utf8');

console.info(`[voxel-guard/web] wrote ${DESTINATION}`);
