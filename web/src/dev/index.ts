import { describeNewGuard } from '../services/index';

import { mountDevRoundPage, shouldMountRoundPage } from './round-page';

/** Unique marker used to prove dev code never reaches a production bundle. */
export const DEV_SENTINEL = 'VG_DEV_ONLY_SENTINEL_4f1c9a';

console.info(`[voxel-guard] dev tools loaded: ${DEV_SENTINEL} / ${describeNewGuard()}`);

// The round harness is opened on request, not on every development load: the
// ordinary page keeps showing the app, and the harness never sits on top of a
// real interface once there is one. It gets its own element appended to the
// document — the app's own container is left strictly alone.
if (shouldMountRoundPage(window.location.search)) {
  const host = document.createElement('div');
  document.body.append(host);
  mountDevRoundPage(host);
}
