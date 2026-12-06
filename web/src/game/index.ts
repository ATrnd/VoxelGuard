export * from './agent';
export * from './cast';
export * from './cast-identities';
export * from './delivery';
export * from './event';
export * from './ids';
export * from './order-book';
export * from './payment';
export * from './round';
export * from './round-runtime';
export * from './round-state';
export * from './services';
export * from './verification';

import { clamp } from '../shared/index';

export interface GuardState {
  readonly health: number;
}

export function createGuardState(health: number): GuardState {
  return { health: clamp(health, 0, 100) };
}
