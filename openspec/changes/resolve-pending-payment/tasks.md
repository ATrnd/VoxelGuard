# Tasks

## 1. The third outcome, and what it breaks

Deliberately first: adding the case makes every exhaustive match over
`PaymentResult` a compile error, and that list is the inventory of places that
assumed a payment either worked or did not.

- [ ] 1.1 Add `pending` to `PaymentResult` in `web/src/game/payment.ts`, carrying
      the same opaque reference `paid` does — verify `npm run typecheck` now
      fails, and record every place it names before fixing any of them
- [ ] 1.2 Add `status(order)` to `PaymentPort`, taking the order and nothing
      else — verify the recordability assertion still holds, so a pending
      outcome survives the log's JSON round trip
- [ ] 1.3 Work through each compile error, making pending explicit at every one
      — verify no `default:` or `else` branch absorbs it, since that is the
      flattening this change exists to remove

## 2. The server's answer

- [ ] 2.1 Add `POST /payment-status` to `server/src/http.ts`, taking only the
      order — verify `http.test.ts` covers the answer for a settled, a rejected,
      a pending and an unknown order
- [ ] 2.2 Reject a request carrying an outcome, a transaction, an amount, an
      account or a key — verify each is rejected rather than ignored, in the
      failing direction, as `/pay`'s tests already do
- [ ] 2.3 Answer a terminal record from the record, without reading the chain —
      verify a check that fails if the chain is asked about a settled order
- [ ] 2.4 Answer a record awaiting resolution by reading the chain **once**, and
      write the resolved record back — verify the second ask needs no chain read
- [ ] 2.5 Verify asking never submits — add a check with a stand-in that fails
      the test if anything is submitted, for every one of the four answers
- [ ] 2.6 Answer "could not be established" when the ledger cannot be read —
      verify it is distinguishable from an order nobody paid for, and from a
      payment that failed
- [ ] 2.7 Comment in the route that a read-shaped request writes the record on
      purpose — verify a reader can tell why, so nobody removes the write and
      makes every ask hit the chain

## 3. The browser's port

- [ ] 3.1 Stop flattening pending into a failure in
      `web/src/services/payment.ts` — verify the existing test that asserted the
      flattening is replaced by one asserting pending is carried through
- [ ] 3.2 Implement `status(order)` over `POST /payment-status` — verify its
      tests cover paid, failed, pending, unknown and unreachable, each as a value
- [ ] 3.3 Verify the request carries only the order — assert the sent body's keys
      are exactly that, as the pay port's test does
- [ ] 3.4 Verify an unreadable answer is never reported as paid — a `paid` with
      no reference, and a `pending` with no reference, are both refused

## 4. The runtime: keeping it, showing it, resolving it

- [ ] 4.1 Keep a pending payment against its order with its reference, and stop
      announcing a failed payment for one — verify no `payment-failed` is
      announced and the order survives
- [ ] 4.2 Release the in-flight payment flag when a pending answer arrives —
      verify a round with an unresolved payment can still pay again, which it
      could not if pending held the flag
- [ ] 4.3 Add `unresolved()` beside `inFlight()` and `findings()` — verify it
      lists the order and the reference, and that nothing records it as an event
- [ ] 4.4 Add `resolvePayment(order)`, announcing `payment-made` for a settled
      payment with the order, amount and service it was asked for — verify the
      delivery that follows a payment begins, as it would have
- [ ] 4.5 Announce `payment-failed` for a chain-recorded rejection, and leave a
      still-unknown payment unresolved — verify all three directions, and that
      resolving removes it from `unresolved()` only when it resolved
- [ ] 4.6 Guard resolving: an unknown order, an order with no unresolved
      payment, one already being resolved — verify each refusal names which it
      was, in the failing direction
- [ ] 4.7 Verify two unresolved orders are kept apart — resolve one, assert the
      other is untouched
- [ ] 4.8 Verify a resolution after its round ended still creates the order —
      assert the order exists and the round declined, which is the existing
      independent-decider behaviour this relies on

## 5. Exercising it by hand

- [ ] 5.1 Let the stand-in payment answer `pending`, behind a cast switch
      labelled for what it stages — verify the harness can produce one without a
      network
- [ ] 5.2 Add a control that resolves an unresolved order, and show what is
      unresolved as plain text — verify the harness's own tests cover pressing
      it, and invent no layout
- [ ] 5.3 Play it by hand with the stand-in: pay, get pending, resolve, see the
      order and the delivery — verify the round reaches a collected delivery
      through the resolved path
- [ ] 5.4 Resolve a **real settled** order by hand through the new route, using
      an order already in the ledger — verify the route, the port and the runtime
      against the real server, with only the timeout stood in. **If a real
      pending payment cannot be staged, say so rather than claiming the path was
      proven end to end**

## 6. Integration

- [ ] 6.1 Run `npm run check` and verify every test passes with no network
      required
- [ ] 6.2 Verify no `@x402` or chain import reached `web/src/game` — the core
      still knows nothing about chains, only a third outcome
- [ ] 6.3 Update `web/src/dev/README.md` with the pending switch and the resolve
      control, and `README.md` if the player-facing story changed — verify the
      documented steps run as written

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- `docs/HANDOFF.md` drops the pending-payment obligation and moves its next
  change on to agent 1309 as a separate Concordium-native service.
