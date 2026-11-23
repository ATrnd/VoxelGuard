# Tasks

## 1. The event vocabulary

- [x] 1.1 Add the three new event kinds to `web/src/game/event.ts` as `type`
      aliases — payment failed (agent and reason, no order and no receipt),
      delivery failed (order and reason), delivery retry requested (order only)
      — and add them to the union; verify `npm run typecheck` fails only on the
      exhaustiveness assertions, which is the signal the next task fixes
- [x] 1.2 Add the three kinds to `GAME_EVENT_TYPES`; verify `npm run typecheck`
      shows the remaining failures are the round machine's `EVENT_STEP` map and
      switch, which group 4 addresses
- [x] 1.3 Change `payment-made`: rename `orderId: string` to
      `orderRef: OrderRef` and add `service: ServiceId` and
      `receiptRef: string`; verify `npm run typecheck` names every call site
      that needs updating
- [x] 1.4 Change the delivery events: `delivery-received` gains
      `orderRef: OrderRef` and drops `agentId`; `delivery-collected` gains
      `orderRef` and drops `agentId` and `deliveryRef`; verify
      `npm run typecheck` names every affected site
- [x] 1.5 Update `web/src/game/event.test.ts` for fifteen kinds: add samples for
      the three new ones, correct the count and the agent-bearing-kinds
      assertions, and keep every existing assertion otherwise untouched; verify
      `npm run test` passes
- [x] 1.6 Add unit tests asserting a failed payment event carries no order
      reference and no receipt, a failed delivery names its order and reason, a
      retry request carries no amount and no receipt, and the delivery events
      name no agent; verify `npm run test` passes

## 2. The order book and its decisions

- [x] 2.1 Add `web/src/game/order-book.ts` with the `OrderStatus` discriminated
      union, the read-only `Order` record (order reference, agent, service,
      round, amount, receipt reference, status), the `OrderBook` keyed by order
      reference, and their `JsonValue` assertions, all as `type` aliases; verify
      `npm run typecheck` passes
- [x] 2.2 Add the empty starting book and the `OrderRejectionReason` literal
      union and result type; verify `npm run typecheck` passes
- [x] 2.3 Add the order decision function over `OrderEvent`, checking the
      unknown order first and then the status precondition, with creation's
      inverted check; verify `npm run typecheck` passes
- [x] 2.4 Add unit tests asserting the book handed in is never modified on
      accept or reject, and that a refusal is a returned value naming one reason
      with nothing thrown; verify `npm run test` passes
- [x] 2.5 Add a unit test asserting a book holding orders in every status
      round-trips through JSON unchanged; verify `npm run test` passes

## 3. The order rules, each with its own tests

- [x] 3.1 Creation: verify `npm run test` passes with cases that a successful
      payment creates an order under its reference, a failed payment is accepted
      and creates none, and a second payment reusing a reference is refused
- [x] 3.2 Origin: verify `npm run test` passes with a case that a created order
      names its agent, service, round, amount and receipt reference
- [x] 3.3 Independence: verify `npm run test` passes with cases that a delivery
      is accepted for an order whose agent was sent away, for an order whose
      round has finished, and for an order paid in an earlier round while a new
      round is under way
- [x] 3.4 Concurrency: verify `npm run test` passes with a case that a delivery
      for one of two orders from different rounds changes only that order and
      leaves the other reading exactly as it did
- [x] 3.5 Lifecycle: verify `npm run test` passes with cases for the happy path
      through delivered to collected, collecting before anything arrived, and a
      second delivery for an already-delivered order
- [x] 3.6 Unknown order: verify `npm run test` passes with a case that an event
      naming an order the book does not hold is refused as unknown
- [x] 3.7 Failure: verify `npm run test` passes with cases that a failed
      delivery leaves the order failed with its reason, the order survives with
      what was paid and for what, and collecting a failed order is refused
- [x] 3.8 Retry: verify `npm run test` passes with cases that a retry is
      accepted only from failed, refused while a delivery is on its way, refused
      after delivery, and that a delivery after a retry is accepted as the first
      would have been
- [x] 3.9 Finality: verify `npm run test` passes with cases that collecting
      twice is refused and that a delivery or retry after collection is refused

## 4. The round sheds delivery

- [x] 4.1 Split the event union into `RoundEvent` and `OrderEvent` with the two
      payment events in both, and add the compile-time assertion that the two
      together cover every event kind exactly; verify `npm run typecheck` passes
- [x] 4.2 Prove the split assertion bites: temporarily drop one kind from one
      side, confirm `tsc` rejects it, record the error text in the change, then
      restore it and verify `npm run typecheck` passes
      — **commit or stash before this probe; never `git checkout` over
      uncommitted work**
- [x] 4.3 Narrow `applyEvent` to `RoundEvent` and remove the delivery branches,
      the `EVENT_STEP` entries for them, and the now-unused status constants;
      verify `npm run typecheck` passes
- [x] 4.4 Prove a delivery cannot be offered to the round: temporarily pass a
      delivery event to `applyEvent`, confirm `tsc` rejects it, record the error
      text in the change, then delete the temporary code and verify
      `npm run typecheck` passes
- [x] 4.5 Remove `delivered` and `collected` from `AgentStatus`; verify
      `npm run typecheck` names every site that referenced them and passes once
      they are gone
- [x] 4.6 Replace `RoundState.deliveryCollected` with
      `orderRef: OrderRef | null`, set it from an accepted payment, and update
      the starting state; verify `npm run typecheck` passes
- [x] 4.7 Add the payment-failed branch to the round: accepted, recording no
      order and no agent as paid; verify `npm run typecheck` passes
- [x] 4.8 Rewrite the round's delivery tests as the round's new rules: verify
      `npm run test` passes with cases that a round finishes with its order
      still running, that a new round starts straight away, that a round records
      its order reference or none, and that the record survives the paid agent
      being sent away
- [x] 4.9 Verify `npm run test` passes with cases that a failed payment leaves
      the round unpaid with no order, that paying again afterwards succeeds, and
      that a second successful payment is still refused as already paid
- [x] 4.10 Verify the whole-round test still passes with delivery removed from
      it, ending at the receive step with an order outstanding; verify
      `npm run test` passes

## 5. Wire-up and integration check

- [x] 5.1 Re-export the order book, its reasons, its result type and its
      functions from `web/src/game/index.ts`; verify `npm run typecheck` passes
- [x] 5.2 Confirm the order book calls no port and reads no clock: grep the new
      module for the three port names, `Date`, `now`, `Math.random`, `async`,
      `await` and `Promise`, and verify there are no matches
- [x] 5.3 Confirm nothing in the order book reads round state and nothing in the
      round reads the book: grep each module for the other's types and verify
      there are no matches
- [x] 5.4 Confirm no order ever leaves the book: grep the module for deletion,
      filtering or reassignment of the book's entries outside creation, and
      verify there is none
- [x] 5.5 Confirm no refund or cancellation crept in: grep both modules for
      refund, cancel and reverse, and verify there are no matches
- [x] 5.6 Confirm `game` still imports only `shared` and its own modules:
      verify `npm run lint` passes with the boundaries rules unchanged
- [x] 5.7 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Task 4.2 — the split is guarded in **both** directions, by two different
mechanisms. Dropping a kind from one side is caught by that machine's own
guards, not by the union assertion: `OrderEvent` still held `PaymentFailed`, so
the union stayed complete. Removing it from `RoundEvent` produced:

```
round-state.ts(125,3):      error TS2353: Object literal may only specify known properties,
  and ''payment-failed'' does not exist in type { … EVENT_STEP … }
round-state.ts(390,10):     error TS2678: Type '"payment-failed"' is not comparable to …
round-state.test.ts(83,3):  error TS2322: Type '"payment-failed"' is not assignable to …
```

Inventing a kind in `OrderEvent` that is not in the union is what the union
assertion catches, alongside the book's own exhaustiveness guard:

```
event.ts(267,3):      error TS2344: Type 'false' does not satisfy the constraint 'true'.
order-book.ts(207,13): error TS2322: Type 'Phantom' is not assignable to type 'never'.
```

Task 4.4 — a delivery cannot be offered to the round's decision, while a valid
round event in the same probe compiled clean:

```
error TS2322: Type '"delivery-received"' is not assignable to type
  '"round-requested" | … | "payment-failed" | "agent-sent-away" | "round-finished"'.
error TS2322: Type '"delivery-collected"' is not assignable to type (the same).
```

Per the standing rule, the work was committed before these probes, so reverting
with `git checkout` could not discard anything.

### Deviations worth noting

- **Task 5.2** greps the order book for `async`, `await` and `Promise` and
  expects no matches. There is **one**: the word "promises" in the module's own
  doc comment, describing what an order *is*. No async syntax exists — a
  narrower grep for `\basync\b|\bawait\b|Promise<|Promise\.` finds nothing.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.

### Carried to the change that adds the runtime

The type split stops a delivery event reaching the round's decision, but nothing
forces a runtime to feed the order book at all. The change that adds the runtime
MUST carry a tracked task for a test that every event kind reaches each machine
that claims it — the guard here covers the shape of the split, not its use.
