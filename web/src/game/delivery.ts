/**
 * Receiving the ordered service.
 *
 * The game core passes a delivery along to the player without interpreting it:
 * what it contains and what format it takes are not stated here. See
 * openspec/specs/delivery.
 */

import type { JsonValue } from '../shared/index';

import type { OrderRef } from './ids';

/**
 * A delivery the player can view and download. The game core treats every
 * field as opaque text and never inspects or interprets it.
 *
 * **Not the same type as the wire's `ServedDelivery`, on purpose.** The server
 * answers where each form is *relative to itself*, and the service layer
 * resolves those paths against the address it reaches the server at before a
 * delivery ever gets here. So these are handles a browser can open, where the
 * wire's are paths that still need resolving — and the game core stays unable
 * to tell where a delivery came from, which is the point. The mapping lives in
 * `services`, next to the thing that knows the server's address.
 */
export type Delivery = {
  /** Identifies this delivery. Opaque text. */
  readonly deliveryRef: string;
  /** What the player needs in order to view it. Opaque text. */
  readonly viewHandle: string;
  /** What the player needs in order to download it. Opaque text. */
  readonly downloadHandle: string;
};

/**
 * What a delivery request reported. An expected failure is this value, never a
 * thrown error.
 */
export type DeliveryResult =
  | { readonly outcome: 'delivered'; readonly delivery: Delivery }
  | {
      readonly outcome: 'failed';
      /** Why the delivery did not arrive, in plain words. */
      readonly reason: string;
    };

/**
 * What the game core needs in order to collect a delivery. Implemented outside
 * the game core; asynchronous because the real one will ask the server.
 */
export interface DeliveryPort {
  collect(order: OrderRef): Promise<DeliveryResult>;
}

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Compile-time proof that a delivery outcome survives the log's JSON round trip. */
export type DeliveryResultIsRecordable = AssertRecordable<DeliveryResult>;
