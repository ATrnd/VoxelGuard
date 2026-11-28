# Proposal

## Why

A payment the server submitted but could not confirm within its deadline is
reported `pending`. The browser's port has nowhere to put that — the game core's
result is paid or failed — so it becomes a failure. A failure carries no order,
so **the round ends with the player's EUDemo gone and nothing to show for it**:
no order, no delivery, nothing to retry. The money moved and the game says it
did not.

Every layer already refuses to call an unconfirmed payment failed, on purpose.
The browser is where that care is lost, and it is lost at the one point where it
costs a player real money.

Nothing has to be guessed to fix it: the chain knows, and the server already
keeps the transaction against the order.

## What Changes

- **A pending payment keeps its order and its transaction.** The runtime holds
  it as runtime state — what is unresolved — alongside what is in flight and
  what each verification found. It is not reported as a failed payment.
- **A new action resolves one: `resolvePayment(order)`.** It asks the server
  again; the server re-reads the chain. A settled transaction becomes
  `payment-made`, with the order it always had, and the delivery that follows
  starts by itself. A chain-recorded rejection becomes `payment-failed`. Still
  unconfirmed stays unresolved, and may be asked again.
- **The server answers a question about an order without paying for it.** A new
  request reads the ledger and, for a record still awaiting resolution, reads
  the chain. It never submits anything.
- **The payment port gains a third outcome and one more operation**, so a
  pending payment is expressible rather than flattened into a failure.

Out of scope, deliberately:

- **Resolving automatically, on a timer.** The player is always in control, and
  a round that quietly retries in the background is harder to reason about than
  one that offers the action. A screen can call it when it wants to.
- **A pending payment surviving a page reload.** Orders do not survive one
  either; the server's ledger is the durable record and already resolves what it
  holds at startup. Making the browser recover its own unresolved payments is
  the persisted-order-book obligation, not this.
- **A new event.** Pending is runtime state, read by no decider, exactly as the
  verification findings are.

## Capabilities

### Modified Capabilities

- `payment`: the port's outcome gains **pending** — submitted, not confirmed,
  carrying a reference — and the port gains an operation that asks again about
  an order already paid for. The existing "either a receipt or a failure"
  requirement is what this changes, so a payment that went through can no longer
  be described as one that did not.
- `round-runtime`: a pending payment is kept with its order rather than reported
  as a failure, is readable as runtime state, and a new action resolves it. The
  guards that action needs — an unknown order, an order that is not pending, one
  already being resolved — belong here too.
- `server-runtime`: a new request that reports an order's payment without paying
  for it, rejecting a request that carries its own answer exactly as `/verify`
  and `/pay` already do.
- `x402-payment`: asking again about a submitted payment, and the rule that
  doing so never submits anything — the question is for the chain, and a second
  submission is the double payment the ledger exists to prevent.

`game-events` is **not** modified, and that is the point of holding pending as
runtime state: the fifteen events stay as they are, no decider reads an
unresolved payment, and the log change inherits no new vocabulary. When a
pending payment resolves it produces `payment-made` or `payment-failed`, both of
which already exist and already mean exactly the right thing.

`orders` is not modified either. An order is created by `payment-made`, whenever
that arrives — including after its round ended, because the round and the order
book decide independently. That is existing behaviour this change relies on
rather than adds.

## Impact

- **Web:** the game core's `PaymentPort` and `PaymentResult` gain the third
  outcome and the second operation; `services/payment.ts` stops flattening
  pending into a failure and gains the asking-again call; the runtime gains the
  state, the action and its guards. The dev harness gains a control for it, so
  the path can be exercised by hand.
- **Server:** a new route, reusing `confirm` and the ledger as they are. No new
  chain reads and no new settings.
- **Shared:** one addition the plan missed. `PaymentOutcome` already carries
  `pending` with its transaction, but **asking** about an order has an answer
  that making a payment never has: *nothing can be said*. An order nobody paid
  for, a record that cannot be read, and a payment written down but never
  confirmed submitted all land there — and the last of those **may or may not
  have moved value**, so it cannot be `refused`, which asserts that nothing was
  signed. Hence an `unknown` outcome, produced only by asking.
- **Forcing it by hand is the hard part.** A pending payment needs a
  confirmation that times out, which the testnet will not do to order. The
  harness needs a way to stage one, or this change ships tested only by
  stand-ins — see `design.md`.
