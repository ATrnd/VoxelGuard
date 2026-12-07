export * from './delivery';
export * from './payment';
export * from './report-text';
export * from './round-runtime';
export * from './verification';

import { createGuardState } from '../game/index';
import { PROJECT_NAME } from '../shared/index';

export function describeNewGuard(): string {
  const state = createGuardState(100);
  return `${PROJECT_NAME}: guard at ${state.health} hp`;
}
