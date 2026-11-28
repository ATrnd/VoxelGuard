# Tasks

## 1. The third outcome, and what it breaks

Deliberately first. The plan expected the compiler to produce the inventory;
**it produced nothing** — see `design.md`, "The compiler does not find the
places". The inventory is therefore by hand, and the exhaustiveness the plan
assumed has to be built.

- [x] 1.1 Add `pending` to `PaymentResult` in `web/src/game/payment.ts`, carrying
      the same opaque reference `paid` does — **measured: `npm run typecheck`
      still passes, zero errors.** Inventory recorded by hand in `design.md`:
      `round-runtime.ts:361` (an `else` that absorbs it, compiling only because
      pending also has a `reason`), `payment.ts:112` (switches on the server's
      type, not this one), `fake-services.ts:233` (a producer), `payment.ts:64`
      (the structural assertion)
- [x] 1.2 Add `status(order)` to `PaymentPort`, taking the order and nothing
      else — verify the recordability assertion still holds, so a pending
      outcome survives the log's JSON round trip
- [x] 1.3 Make the runtime's consumer an exhaustive `switch` with a `never`
      check, replacing the `if`/`else` — verify by adding a fourth outcome
      temporarily and confirming it fails to compile, then reverting. This is
      the safety net the plan assumed existed
- [x] 1.4 Work through each place in the inventory, making pending explicit —
      verify no `default:` or `else` branch absorbs it anywhere

## 2. The server's answer

- [x] 2.1 Add `POST /payment-status` to `server/src/http.ts`, taking only the
      order — verify `http.test.ts` covers the answer for a settled, a rejected,
      a pending and an unknown order
- [x] 2.2 Reject a request carrying an outcome, a transaction, an amount, an
      account or a key — verify each is rejected rather than ignored, in the
      failing direction, as `/pay`'s tests already do
- [x] 2.3 Answer a terminal record from the record, without reading the chain —
      verify a check that fails if the chain is asked about a settled order
- [x] 2.4 Answer a record awaiting resolution by reading the chain **once**, and
      write the resolved record back — verify the second ask needs no chain read
- [x] 2.5 Verify asking never submits — add a check with a stand-in that fails
      the test if anything is submitted, for every one of the four answers
- [x] 2.6 Answer "could not be established" when the ledger cannot be read —
      verify it is distinguishable from an order nobody paid for, and from a
      payment that failed
- [x] 2.7 Comment in the route that a read-shaped request writes the record on
      purpose — verify a reader can tell why, so nobody removes the write and
      makes every ask hit the chain

## 3. The browser's port

- [x] 3.1 Stop flattening pending into a failure in
      `web/src/services/payment.ts` — verify the existing test that asserted the
      flattening is replaced by one asserting pending is carried through
- [x] 3.2 Implement `status(order)` over `POST /payment-status` — verify its
      tests cover paid, failed, pending, unknown and unreachable, each as a value
- [x] 3.3 Verify the request carries only the order — assert the sent body's keys
      are exactly that, as the pay port's test does
- [x] 3.4 Verify an unreadable answer is never reported as paid — a `paid` with
      no reference, and a `pending` with no reference, are both refused

## 4. The runtime: keeping it, showing it, resolving it

- [x] 4.1 Keep a pending payment against its order with its reference, and stop
      announcing a failed payment for one — verify no `payment-failed` is
      announced and the order survives
- [x] 4.2 Release the in-flight payment flag when a pending answer arrives —
      verify a round with an unresolved payment can still pay again, which it
      could not if pending held the flag
- [x] 4.3 Add `unresolved()` beside `inFlight()` and `findings()` — verify it
      lists the order and the reference, and that nothing records it as an event
- [x] 4.4 Add `resolvePayment(order)`, announcing `payment-made` for a settled
      payment with the order, amount and service it was asked for — verify the
      delivery that follows a payment begins, as it would have
- [x] 4.5 Announce `payment-failed` for a chain-recorded rejection, and leave a
      still-unknown payment unresolved — verify all three directions, and that
      resolving removes it from `unresolved()` only when it resolved
- [x] 4.6 Guard resolving: an unknown order, an order with no unresolved
      payment, one already being resolved — verify each refusal names which it
      was, in the failing direction
- [x] 4.7 Verify two unresolved orders are kept apart — resolve one, assert the
      other is untouched
- [x] 4.8 Verify a resolution after its round ended still creates the order —
      assert the order exists and the round declined, which is the existing
      independent-decider behaviour this relies on

## 5. Exercising it by hand

- [x] 5.1 Let the stand-in payment answer `pending`, behind a cast switch
      labelled for what it stages — verify the harness can produce one without a
      network
- [x] 5.2 Add a control that resolves an unresolved order, and show what is
      unresolved as plain text — verify the harness's own tests cover pressing
      it, and invent no layout
- [x] 5.3 Play it with the stand-in: pay, get pending, resolve, see the order
      and the delivery — the page's own tests press the controls and reach a
      collected delivery through the resolved path. **Not yet pressed by a
      person in a browser**; that is part of 5.4's session
- [x] 5.4 Done by hand, in two parts, and **what it does not prove is recorded
      below**.

      **Proven, Part A (stand-in, no money):** paying left an unresolved
      payment, with no `payment-failed` and no order — the bug being gone.
      Pressing resolve produced `payment-made`, the order and its delivery, and
      the unresolved list went back to none. The resolved path reaches a
      collected delivery.

      **Proven, Part B (real server, read-only):** `/payment-status` reported
      `order-1` as paid with transaction `3fd36b2f…13605`, answered from the
      record. A request adding `outcome` was refused, naming the field. An order
      nobody paid for reported `unknown`, not a failure.

      **NOT proven: a payment that genuinely timed out, resolved against the
      real chain.** The testnet cannot be made to time out on request, so the
      timeout is the one thing still stood in. Everything either side of it —
      the route, the port, the runtime, the record and the chain read — ran for
      real. This is the same class of gap as the amount bug, which green unit
      tests also did not catch, so it is written down rather than ticked past.

## 6. Integration

- [x] 6.1 Run `npm run check` and verify every test passes with no network
      required
- [x] 6.2 Verify no `@x402` or chain import reached `web/src/game` — the core
      still knows nothing about chains, only a third outcome
- [x] 6.3 Update `web/src/dev/README.md` with the pending switch and the resolve
      control, and `README.md` if the player-facing story changed — verify the
      documented steps run as written

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- `docs/HANDOFF.md` drops the pending-payment obligation and moves its next
  change on to agent 1309 as a separate Concordium-native service.
