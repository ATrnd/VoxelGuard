/**
 * Paying for an ordered service.
 *
 * The port accepts only an agent already known to be legit, so "no payment
 * without a passed verification" is a property of the signature rather than a
 * check someone has to remember. See openspec/specs/payment.
 */

import type { JsonValue } from '../shared/index';

import type { LegitAgent } from './agent';
import type { Amount, OrderRef } from './ids';

/**
 * What a payment reported. An expected failure is this value, never a thrown
 * error. Declared as `type` aliases so the recordability assertion can see them.
 */
export type PaymentResult =
  | {
      readonly outcome: 'paid';
      /** Identifies the payment later. Opaque text to the game core. */
      readonly transactionRef: string;
    }
  | {
      readonly outcome: 'pending';
      /**
       * Submitted, and not confirmed. **Not a failure.**
       *
       * Carries the same kind of reference `paid` does, which is what makes it
       * answerable again: {@link PaymentPort.status} takes the order and the
       * service reads the chain. Nothing here may claim the value did not
       * move, because nothing here knows that.
       */
      readonly transactionRef: string;
      /** Why it is not yet known, in plain words. */
      readonly reason: string;
    }
  | {
      readonly outcome: 'failed';
      /**
       * Why the payment did not go through, in plain words.
       *
       * A failure means **no value moved**: either nothing was submitted, or
       * what was submitted was rejected where value moves.
       */
      readonly reason: string;
    };

/**
 * What the game core needs in order to pay for an order. Implemented outside
 * the game core; asynchronous because the real one will ask the server.
 *
 * Takes a {@link LegitAgent}: an agent whose role is unestablished, or
 * established as villain or stranger, cannot be passed at all.
 */
export interface PaymentPort {
  pay(order: OrderRef, agent: LegitAgent, amount: Amount): Promise<PaymentResult>;
  /**
   * Ask again about a payment already made for an order.
   *
   * Takes the order and nothing else: who was paid, from where, and with what
   * key were settled when the payment was made, and none of them is the game
   * core's business to restate.
   *
   * **Asking never pays.** It is how a {@link PaymentResult} of `pending`
   * becomes a `paid` or a `failed` — the service looks again at whatever it
   * submitted, rather than submitting anything further.
   */
  status(order: OrderRef): Promise<PaymentResult>;
}

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Compile-time proof that a payment outcome survives the log's JSON round trip. */
export type PaymentResultIsRecordable = AssertRecordable<PaymentResult>;
