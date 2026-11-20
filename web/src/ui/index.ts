import { ASSET_BASE_PATH } from '../assets/index';
import { createGuardState } from '../game/index';
import { PROJECT_NAME } from '../shared/index';

export function renderPlaceholder(target: HTMLElement): void {
  const guard = createGuardState(100);
  target.textContent = `${PROJECT_NAME} — ${guard.health} hp (assets: ${ASSET_BASE_PATH})`;
}
