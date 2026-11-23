# Design

## Context

See proposal.md — Why, its table of what the event vocabulary lacks, and its
note on the third new event kind. The relevant existing state:

- `round-state.ts` holds one decision function over all twelve event kinds, with
  two guards: `EVENT_STEP` is a mapped type over `GameEvent['type']`, and a
  `never` guard ends the switch. Together they mean no event kind can exist
  without a step and a branch.
- `AgentStatus` includes `delivered` and `collected`, and `RoundState` carries
  `deliveryCollected` — all three only make sense while delivery is the round's
  business.
- `ids.ts` already has branded `OrderRef`, `ServiceId` and `Amount`.
- `round-steps` is unchanged by this work: the `receive` step remains, and is
  now where the player watches an order rather than where a delivery must land.

## Goals / Non-Goals

**Goals:**

- Make "a delivery is not the round's business" a compile error rather than a
  runtime refusal, so no caller can route one wrongly.
- Keep the guard that every event kind has a decision, now that there are two
  machines rather than one.

**Non-Goals:**

- Routing events to the two machines. A runtime does that, and it is the next
  change; nothing here calls anything.
- Refunds, cancellation, or any way for an order to leave the book.

## Decisions

### Two decision functions, with the event union split and proven complete

`GameEvent` is partitioned at the type level:

```
RoundEvent  = round-requested, service-chosen, agent-arrived, agent-picked,
              verification-started, verification-finished,
              verification-unavailable, payment-made, payment-failed,
              agent-sent-away, round-finished
OrderEvent  = payment-made, payment-failed, delivery-received, delivery-failed,
              delivery-retry-requested, delivery-collected
```

The two payment events belong to **both**: a payment is the round's one payment
*and* the thing that creates an order. Everything else belongs to exactly one.

A compile-time assertion proves the two sets together cover `GameEvent['type']`
exactly — no kind missing, none invented. That is how the existing guard
survives the split: previously one mapped type and one `never` guard covered
every kind; now each machine has its own pair, and the union assertion closes
the gap between them.

The payoff is the spec scenario "deliveries are not the round's business":
`applyEvent` takes a `RoundEvent`, so handing it a delivery does not compile.
Compare the alternative of keeping one function that refuses delivery events at
runtime — that is the placeholder-refusal pattern the previous change spent
effort deleting.

Alternative considered: one function over both states. Rejected — the round and
the book have independent lifetimes, which is the entire point of the change;
fusing their states would reintroduce the coupling through the back door.

### The order book is keyed by order reference; the agents list stays a list

The book is a plain record from `OrderRef` to order. With
`noUncheckedIndexedAccess`, a lookup is `Order | undefined`, which *is* the
unknown-order check the spec requires — no separate existence test to forget.

This differs deliberately from `RoundState.agents`, which is an ordered list.
Arrival order is meaningful for agents and a UI will show it; order creation
order is not, because each order records its own round, and lookup by reference
is the only access pattern the rules need.

### An order's status is a discriminated union

```
{ kind: 'paid' }
{ kind: 'delivered';       deliveryRef: string }
{ kind: 'collected';       deliveryRef: string }
{ kind: 'delivery-failed'; reason: string }
```

So a delivery reference exists exactly when there is a delivery, and a failure
reason exactly when there is a failure. The same shape as role knowledge and the
verification result, and it makes the retry rule a discriminant check rather
than a combination of flags.

`paid` is the name the request uses, and it means "paid, delivery expected or on
its way" — which is why a retry is refused there. A retry moves
`delivery-failed` back to `paid`.

### Check order in the book, and the round's order unchanged

The book checks: **is this order known, then is its status one this event is
allowed from.** Unknown-order comes first so a stale or wrong reference is
reported as unknown rather than as a wrong status.

Creation is the exception that proves the rule: a payment names an order that is
*supposed* not to exist, so its check is inverted — an existing reference is
refused as already existing.

The round's documented order — round number, then whether the round has
finished, then step order, then the event's own preconditions — is untouched.

### What the round sheds

`AgentStatus` loses `delivered` and `collected`: neither can happen inside a
round any more. `paid` stays, because the round still records whom it paid and
the one-payment rule reads it. With only `paid` left above the line, the
`PAID_OR_BEYOND` and `DELIVERED_OR_BEYOND` constants collapse into plain
comparisons.

`RoundState.deliveryCollected` becomes `orderRef: OrderRef | null`. Two changes
ago a flag was added here because dismissal destroyed the status it would have
been read from; that reasoning holds unchanged, and the field is still the only
record of what the round bought — it now records *which order* rather than
*whether it was collected*, because collection is no longer something a round
can witness.

### Payment failed is accepted by both machines and changes neither

The round accepts it and records nothing: no agent becomes paid, no order
reference is stored, so the one-payment rule still sees an unpaid round. The
book accepts it and creates no order. Both acceptances are what make the rule
testable instead of being the absence of an event.

Alternative considered: refusing it in both. Rejected — a refusal would say the
event was wrong, when in fact it is a legitimate thing that happened and belongs
in the log.

## Risks / Trade-offs

- **This change is larger than the ones before it.** Three capabilities, fifteen
  event kinds, a new module, and edits to two archived modules. It could be split
  — the event vocabulary first, then the order book, then the round's removals —
  at the cost of leaving the vocabulary briefly describing events nothing
  consumes. Worth raising before applying rather than discovering mid-way.
- **Routing is now a runtime responsibility and nothing checks it.** The type
  split stops a delivery reaching the round, but nothing forces a runtime to
  feed the book *at all*. The guard covers the shape of the split, not its use;
  the runtime change owns a test that every event reaches the machines that
  claim it.
- **Renaming `payment-made.orderId` to `orderRef` touches archived code** —
  `event.ts`, its tests, and `round-state.ts`. Mechanical, and the compiler finds
  every site, but it is a rename in a capability already archived rather than a
  pure addition.
- **An order is never removed from the book, so the book only grows** → Intended:
  it is the record of what the player bought. A session-length game has no
  pressure here, and no eviction rule could be written without deciding refunds.

## Open Questions

- Whether an order should record its delivery attempts — how many retries, and
  why each failed — rather than only the latest failure's reason. Safely
  deferrable: it adds a list to one variant, changes no requirement and no task
  here, and the case for it only becomes real once something displays an order's
  history to the player.
