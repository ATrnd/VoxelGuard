import { describeNewGuard } from '../services/index';

import { mountDevRoundPage, shouldMountRoundPage } from './round-page';

/** Unique marker used to prove dev code never reaches a production bundle. */
export const DEV_SENTINEL = 'VG_DEV_ONLY_SENTINEL_4f1c9a';

console.info(`[voxel-guard] dev tools loaded: ${DEV_SENTINEL} / ${describeNewGuard()}`);

// The round harness is opened on request, not on every development load. Its
// page, `dev.html`, is empty until the marker asks for it, and the harness
// never sits on top of a real interface: the game page has the root URL and no
// way to reach here. It gets its own element appended to the document, so
// whatever else a page holds is left strictly alone.
if (shouldMountRoundPage(window.location.search)) {
  const host = document.createElement('div');
  document.body.append(host);
  mountDevRoundPage(host);
}
