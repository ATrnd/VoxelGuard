# Proposal

## Why

Delivery currently belongs to the round, and that is wrong in a way the player
will feel. A round holds the delivery rules, so the round cannot end until the
delivery arrives, the agent must still be present for it, and only one thing can
ever be in flight. The consequences:

- **A slow delivery freezes the game.** The player cannot send the last agent
  away, cannot finish, and cannot start a new round, because the round is still
  waiting.
- **Dismissing the agent strands the delivery.** The round keys delivery off the
  agent's status, so the thing the player paid for depends on keeping its seller
  on screen.
- **A failed delivery is unrecoverable.** There is no way to say a delivery
  failed and no way to ask for it again, so a paid order with a failed delivery
  is simply lost.

An order is a promise: created by a payment, outliving the round, retryable. Once
orders stand on their own, the round goes back to being about choosing and
verifying, and several orders can run at once across rounds.

## What Changes

- **A new `orders` capability** with its own read-only order book keyed by order
  reference, and its own pure decision function returning either the new book or
  a refusal with a reason code from a fixed set.
- **Only a successful payment creates an order**, carrying where it came from:
  the agent, the service, the round number, the amount and the payment receipt
  reference. A failed payment creates no order.
- **An order is independent of the round and of the agent.** Sending agents away
  and finishing a round never cancel, reject or alter an order. A round can
  finish with its order still running, and the next round starts immediately.
- **Lifecycle**: paid → delivered → collected, plus a failed state carrying its
  reason. A retry is accepted only while the order shows as failed — never while
  a delivery is already on its way — and costs nothing. Collecting is final;
  collecting twice is refused. Refunds are out of scope.
- **Delivery events refer to the order**, not to the round or to the agent being
  present: a delivery for an order from an earlier round is accepted, and one for
  an unknown order is refused.
- **`round-progression` sheds the delivery rules.** The rule requiring a delivery
  after a payment in this round is removed and its equivalent moves to `orders`.
- **One payment per round, and payment only for an agent whose verification
  passed this round, both stay exactly where they are** in `round-progression`.

Out of scope and unchanged: no service is called, no clock is read, no UI, no
Concordium code. What the order tracker shows and what a delivery contains both
stay undecided.

## Capabilities

### New Capabilities

- `orders`: an order as a promise created by a payment — what it remembers, how
  it progresses from paid to delivered to collected, how a failed delivery is
  retried, and the guarantee that nothing in a round can disturb it.

### Modified Capabilities

- `round-progression`: loses the delivery rules, and records its order rather
  than whether a delivery was collected.
- `game-events`: the vocabulary grows by three kinds, and the payment and
  delivery events change shape. See below.

## The event vocabulary has to change, and by more than expected

An order must remember the agent, the service, the round, the amount and the
payment receipt. Checked against the events as they stand:

| the order needs | the event carries |
| --- | --- |
| agent | ✅ `payment-made.agentId` |
| round | ✅ `payment-made.round` |
| amount | ✅ `payment-made.amount` |
| **service** | ❌ nowhere on the payment event |
| **receipt reference** | ❌ nowhere on any event |
| **order reference on a delivery** | ❌ delivery events key off `agentId` |

So the changes are not only additive:

- **`payment-made`** gains the service and the receipt reference, and its
  `orderId: string` becomes `orderRef: OrderRef` — the branded type the request
  names as the order's id. Branded strings are plain text at runtime and already
  proven to satisfy the recordability constraint.
- **`delivery-received`** gains `orderRef` and **drops `agentId`**: a delivery
  belongs to an order, and tying it to an agent is exactly the coupling this
  change exists to remove.
- **`delivery-collected`** gains `orderRef` and drops both `agentId` and
  `deliveryRef`, the latter being already on the order by then.

### Three new event kinds, one more than the request names

The request anticipated **delivery failed** and **delivery retry requested**.
Both are needed and are added.

I am proposing a third, **payment failed**, and saying so plainly because it was
not asked for. The rule "a failed payment creates no order and does not count as
the round's one payment, so the player can try paying again" is otherwise the
*absence* of an event, which means nothing can test it and the hash-chained log
has no record that money was attempted. With the event, both the round and the
order book accept it and visibly do nothing, which is testable, and the log is
complete. If you would rather not have it, the rule stays true by construction —
it just stops being verifiable, and I would drop one requirement from each
modified capability.

That takes the vocabulary to **fifteen** event kinds.

## Impact

- **Code**: a new `web/src/game/order-book.ts` plus tests; `event.ts` and its
  tests for the three new kinds and three changed shapes; `round-state.ts` and
  its tests for the removed delivery rules and the new record.
- **Guards kept**: every event kind still needs a decision, now across two
  machines — see design.md for how the two event sets are proven to cover the
  union exactly.
- **Dependencies**: none added.
- **Later changes**: the runtime calls the delivery port and feeds the resulting
  events into the order book; the log records both books; the UI reads the order
  book for its tracker.

### What the finished round should record instead

The request asks for a proposal rather than a decision. A round no longer waits
for a delivery, so `deliveryCollected` is meaningless — by the time a delivery is
collected the round may be long over.

**Proposed: the round records its order reference, or nothing if no payment was
made.** This answers "was a payment made?" exactly as a boolean would, and also
says *which* order the round produced — which is what links a finished round to
the thing still running, and what any later tracker or summary will want. A bare
`paymentMade: boolean` would answer the narrower question and throw that link
away for no saving. Say the word if you prefer the boolean.

### Recorded assumptions

Neither open decision is touched: nothing here describes a tracker or a
delivery's contents.

- **An order's status is a discriminated union**, not a status string beside
  nullable fields, so a delivery reference exists only once delivered and a
  failure reason only once failed. This matches how role knowledge and
  verification results are already modelled.
- **A delivery event carries the round it happened in**, not the round its order
  came from. The order already remembers its own round, and every event carrying
  "when this happened" is what makes the log readable round by round.
- **The agent's statuses `delivered` and `collected` disappear** from the round,
  because neither can happen inside it any more. `paid` stays: the round still
  records whom it paid, and the one-payment rule reads it.
- **An order is never removed from the book.** Collected is final, and the book
  is the record of what the player bought.
- **No cap on concurrent orders**, matching the absence of any assumed agent
  count.
