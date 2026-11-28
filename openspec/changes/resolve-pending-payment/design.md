# Design

## Context

See `proposal.md` — Why. What already exists, and shapes this:

- **The server keeps everything needed.** `ledger.ts` records
  `pending-unknown` with its transaction; `awaitsResolution` says which records
  still want the chain asked; `confirm` in `payment.ts` already maps a chain
  answer to paid / failed / pending; `resolveOutstanding` already walks the
  unresolved records at startup. This change mostly **exposes** that to the
  browser rather than building it.
- **`PaymentOutcome` already carries `pending` with its transaction.** The wire
  vocabulary needs nothing new, which is why this is small.
- **The loss happens in one function.** `asPaymentResult` in
  `web/src/services/payment.ts` maps the server's four outcomes onto the core's
  two, and flattens `pending` into a failure with the transaction in the reason
  text. That is the bug, and it was a deliberate choice made when the core had
  nowhere else to put it.
- **`retryDelivery(order)` is the precedent** for the new action: an action
  named by an order, guarded against being run twice at once, that asks a
  service again and announces what came back.
- **Late answers are already handled.** `dispatch` puts each event to the round
  and the order book independently, and its comment says why: "which is what
  lets a payment landing after the round ended still create its order." A
  resolution arriving after the round moved on therefore needs no special case
  — the order is created, the round declines, and that is correct.

## Goals / Non-Goals

**Goals:**

- A payment that went through is never shown as failed.
- A pending payment keeps its order, so there is something to resolve.
- Resolving is the player's action, and asking never pays twice.

**Non-Goals:**

- Automatic retry on a timer.
- A pending payment surviving a page reload.
- A new event, or any change to the fifteen.
- Any change to the price, the cap, the ledger's format or the three x402
  parties.

## Decisions

### Pending is runtime state, not an event

The project already has three categories, and the handoff names them: the
round, the orders, and runtime state — "neither the round nor the orders, but
useful to a screen", read by no decider, never recorded. An unresolved payment
is exactly that shape: a screen needs it to offer the action, and nothing that
decides anything should read it.

So the runtime gains a third reader beside `inFlight()` and `findings()` —
`unresolved()` — and no sixteenth event is invented. When a pending payment
resolves it produces `payment-made` or `payment-failed`, which already exist
and already mean the right thing.

_Alternative considered:_ a `payment-pending` event. Rejected for now — it would
be vocabulary the log change inherits before the log exists, and the handoff's
deferred list is the right place for "should the log record that we were
unsure". It is worth revisiting **with** the log change, not before it.

### The server answers; the browser only asks

"Verification results come from the server, never decided in the browser" is a
core rule, and a payment outcome is the same kind of thing. The browser must not
look at the chain, so resolving is a request: `POST /payment-status` taking only
the order.

The route reuses what exists. For a record in a terminal state it answers from
the record and does not touch the chain; for one that `awaitsResolution` it calls
`confirm` with **one** attempt — the caller is a person pressing a control, and
five looks behind one press is a worse experience than an honest "still
pending". It writes the resolved record back, so the next ask is free.

_Alternative considered:_ reusing `/pay` and letting it notice the order is
already recorded. Rejected — `/pay` means "move money", and a request that
sometimes pays and sometimes only reports is the kind of overloading that makes
a double payment thinkable. A separate route cannot pay by construction.

### The port gains a third outcome, so the flattening has nowhere to happen

`PaymentResult` in the game core becomes three cases, and `PaymentPort` gains
`status(order)`. The core stays ignorant of chains: `pending` carries the same
opaque reference `paid` does.

This is the change's one real cost. `PaymentResult` is referenced by the
runtime, the stand-ins and the recordability assertion, so a third case touches
each — and a `switch` that was exhaustive over two cases now fails to compile
until it handles the third. **That is the point**: the compiler finds every
place that assumed a payment either worked or did not, which is exactly the
assumption that lost the order.

### Resolving refuses rather than doing nothing

Three guards, each probed in the failing direction, following `retryDelivery`:
an order with no unresolved payment, an order that never existed, and one
already being resolved. A `resolving: Set<OrderRef>` mirrors `delivering`.

The refusal names which it was, because "nothing happened" is the least useful
thing a control can report.

### A pending payment is not a payment in flight

`inFlight().paying` is a boolean guarding "one payment call at a time". A
pending payment is **not** in flight — nothing is being waited on — so it must
not hold that flag, or a round with one unresolved payment could never pay
again. The flag is released when the pending answer arrives, like any other
answer; only the unresolved entry remains.

## Risks / Trade-offs

- **A third `PaymentResult` case ripples.** Every exhaustive match over it must
  grow. Mitigated by that being a compile error rather than a silent fallthrough
  — and it is the mechanism that proves nothing still assumes two outcomes.
- **Staging a pending payment is hard.** The real path needs a confirmation that
  times out, and the testnet will not oblige on request. The stand-in services
  can produce `pending` directly and should gain a cast switch for it, so the
  harness can play the whole path by hand — otherwise this ships proven only by
  unit tests, which is how the amount bug reached a browser. **Resolving a real
  pending payment end to end may not be demonstrable**; the honest fallback is
  to resolve a *settled* order through the new route by hand, which exercises
  the route, the port and the runtime, with only the timeout itself stood in.
- **A player could press resolve forever** on a payment the chain never
  confirms. That is the truth of the situation rather than a defect — but the
  reason shown should make clear that asking again is the only move, and that
  the money may have left.
- **Two orders could both be unresolved**, since a round can pay more than once
  across its lifetime. The state is keyed by order for that reason, not a single
  slot.
- **The server now writes the ledger on a read-shaped request.** Defensible —
  it is recording what the chain said, not a decision of its own — but it means
  a request named "status" has an effect, which is worth a comment in the route
  so nobody later "optimises" the write away and makes every ask hit the chain.

## Migration Plan

Nothing to migrate. Existing ledger records already carry the stages this reads,
including the two `settled` orders from the live payments, which answer from the
record without touching the chain. The browser holds no persisted state to
upgrade.

Rolling back means removing the route, the action and the third outcome — and
restoring the flattening, which is the bug. Nothing on chain is ours to undo.

## Open Questions

- **What a screen calls an unresolved payment.** The harness will need a label
  and a control; the real interface is unspecified and is never invented here.
- **Whether a resolved-settled payment should also be reported in the round it
  resolves in**, rather than only creating its order. The round declining a
  late payment is existing behaviour and correct; whether a player should *see*
  something in the current round is a UI question, not a rules one.
