import { describeNewGuard } from '../services/index';

/** Unique marker used to prove dev code never reaches a production bundle. */
export const DEV_SENTINEL = 'VG_DEV_ONLY_SENTINEL_4f1c9a';

console.info(`[voxel-guard] dev tools loaded: ${DEV_SENTINEL} / ${describeNewGuard()}`);
