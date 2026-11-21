export * from './agent';
export * from './event';
export * from './round';

import { clamp } from '../shared/index';

export interface GuardState {
  readonly health: number;
}

export function createGuardState(health: number): GuardState {
  return { health: clamp(health, 0, 100) };
}
