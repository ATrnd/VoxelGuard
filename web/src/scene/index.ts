import { ASSET_BASE_PATH } from '../assets/index';
import { createGuardState } from '../game/index';
import { clamp } from '../shared/index';

export function describeScene(): string {
  const guard = createGuardState(clamp(120, 0, 100));
  return `scene: assets at ${ASSET_BASE_PATH}, guard at ${guard.health} hp`;
}
