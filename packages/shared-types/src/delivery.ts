/**
 * What is asked for when collecting a delivery, and what comes back.
 *
 * Shared because the browser asks and the server answers. The rules about what
 * a delivery *means* for an order stay in the game; the rules about what was
 * bought and where it is kept stay in the server.
 *
 * The shape makes two mistakes unrepresentable:
 *
 * - **A request cannot carry an answer.** There is no field for an outcome, a
 *   reference, a report or an account, so nothing that would decide the answer
 *   can arrive from outside. Collecting a delivery is not a thing the browser
 *   gets to assert.
 * - **A delivery cannot arrive without both of its forms.** `delivered` carries
 *   a reference and a way to reach each form, and no reason-for-failing;
 *   `failed` carries a reason and nothing to reach. There is no state in which
 *   a caller holds half a delivery.
 *
 * **The two forms are addressed by path, not by URL.** The server answers
 * where each form is relative to itself, and the caller resolves that against
 * the address it already reaches the server at. So the server never has to be
 * told its own public address, and there is no second half of an agreement to
 * keep in step with `VITE_SERVER_URL`. It is also why the game's own
 * `Delivery` is a different type rather than this one: by the time the game
 * sees a delivery the paths have been resolved into handles a browser can
 * open, and the two must not be confused for each other.
 */

/**
 * What the browser sends in order to collect a delivery.
 *
 * The order and nothing else. Who was paid, what it cost and what was bought
 * were all settled when the payment was made, and none of them is the
 * browser's to restate.
 */
export type DeliveryRequest = {
  /** The order whose delivery is being collected. */
  readonly order: string;
};

/**
 * A delivery as the server serves it.
 *
 * Every field is opaque to the caller: nothing here says what the delivery
 * contains or what format it takes, which is what lets the game core pass a
 * delivery along without interpreting it.
 */
export type ServedDelivery = {
  /** Identifies this delivery. Opaque text. */
  readonly deliveryRef: string;
  /** Where the readable form is, relative to the server. */
  readonly viewPath: string;
  /** Where the keepable form is, relative to the server. */
  readonly downloadPath: string;
};

/**
 * How collecting a delivery ended.
 *
 * - `delivered` — the server holds what was bought for this order and says
 *   where to reach it.
 * - `failed` — it does not, and says why. Nothing was bought, what was bought
 *   cannot be read, or it was never kept.
 *
 * There is deliberately no third outcome. Collecting asks about something the
 * server either has or has not; unlike a payment there is nothing in flight to
 * be pending about, and nothing that could have half-happened.
 */
export type DeliveryAnswer =
  | { readonly outcome: 'delivered'; readonly delivery: ServedDelivery }
  | { readonly outcome: 'failed'; readonly reason: string };
