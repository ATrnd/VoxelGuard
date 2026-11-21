/**
 * Identifiers the ports pass around. Each is branded so none can stand in for
 * another, which matters most where two of them are text arguments sitting next
 * to each other in the same call.
 *
 * A branded value stays a plain string at runtime and is assignable to
 * `string`, so these flow into the plain-text fields of existing game events
 * without conversion.
 */

import type { Branded } from '../shared/index';

/** Identifies a service the player can order. */
export type ServiceId = Branded<string, 'ServiceId'>;

/** Identifies one order through payment and delivery. */
export type OrderRef = Branded<string, 'OrderRef'>;

/**
 * An amount as text, in no blockchain-specific format. Branded so it cannot be
 * swapped with an {@link OrderRef}: both are text, and an unbranded amount
 * would silently accept one.
 */
export type Amount = Branded<string, 'Amount'>;

export function toServiceId(value: string): ServiceId {
  return value as ServiceId;
}

export function toOrderRef(value: string): OrderRef {
  return value as OrderRef;
}

export function toAmount(value: string): Amount {
  return value as Amount;
}
