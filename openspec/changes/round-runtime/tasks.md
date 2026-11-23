# Tasks

## 1. Routing, provably exhaustive

- [ ] 1.1 Add `ROUND_EVENT_TYPES` and `ORDER_EVENT_TYPES` to
      `web/src/game/event.ts`, each tied to its union by the same `IsSame`
      assertion used for `GAME_EVENT_TYPES`; verify `npm run typecheck` passes
- [ ] 1.2 Prove the new assertions bite: temporarily omit one kind from one
      list, confirm `tsc` rejects it, record the error text in the change, then
      restore it and verify `npm run typecheck` passes
      — **commit or stash before this probe; never `git checkout` over
      uncommitted work**
- [ ] 1.3 Add a unit test asserting the two lists partition
      `GAME_EVENT_TYPES` — every kind in at least one, the payment kinds in
      both, the delivery kinds only in the order list; verify `npm run test`
      passes

## 2. The runtime's interface, in the game layer

- [ ] 2.1 Add `web/src/game/round-runtime.ts` with the `RoundRuntime` interface
      — the nine player actions, the arrivals input, the readable round, orders
      and in-flight view, and `subscribe` — plus the `RuntimeRefusal` reason
      union, kept separate from the rules' `RejectionReason`; verify
      `npm run typecheck` passes
- [ ] 2.2 Add the `ROUTE` table as a mapped type over every event kind, with
      the payment kinds routed to both and the delivery kinds to the orders
      only; verify `npm run typecheck` passes
- [ ] 2.3 Prove the route table cannot miss a kind: temporarily remove one
      entry, confirm `tsc` rejects it, record the error text in the change, then
      restore it and verify `npm run typecheck` passes
- [ ] 2.4 Add a unit test asserting `ROUTE` agrees with `ROUND_EVENT_TYPES` and
      `ORDER_EVENT_TYPES` for all fifteen kinds — the recorded routing
      obligation, discharged; verify `npm run test` passes
- [ ] 2.5 Re-export the interface and the table from `web/src/game/index.ts`;
      verify `npm run typecheck` passes

## 3. The runtime implementation, in the services layer

- [ ] 3.1 Add `web/src/services/round-runtime.ts` with
      `createRoundRuntime({ verification, payment, delivery, newOrderRef })`
      holding the round, the order book, the agent roster and the in-flight
      sets; verify `npm run typecheck` passes
- [ ] 3.2 Add the event pipeline: route each event by the table, put it to each
      machine that claims it, commit each machine's new state independently, and
      notify listeners of accepted events, refusals and state changes; verify
      `npm run typecheck` passes
- [ ] 3.3 Add the synchronous actions — request a round, choose a service, an
      agent arrives, pick, send away — each a single event through the pipeline;
      verify `npm run test` passes with a case per action
- [ ] 3.4 Add end-round as one all-or-nothing action computed on a working copy:
      dismiss everyone, then finish; verify `npm run test` passes with cases
      that it ends a round with two agents present, and that a refusal partway
      leaves the round exactly as it was
- [ ] 3.5 Add the verify action: refuse a second verification of the same agent
      before calling, emit the started event, call the port, then apply the
      result; verify `npm run typecheck` passes
- [ ] 3.6 Add the reveal chain: on a revealing result, replace the roster's
      agent with the output of the reveal helper so a later payment can narrow
      it to a legit agent; verify `npm run typecheck` passes
- [ ] 3.7 Add the pay action: refuse when no payment may run or the agent is not
      legit, mint an order reference, call the port, then apply the payment
      result to both machines; verify `npm run typecheck` passes
- [ ] 3.8 Start the delivery automatically on a successful payment, in the
      background, without the player waiting; verify `npm run typecheck` passes
- [ ] 3.9 Add the collect and retry actions, each refusing a second delivery for
      the same order before calling; verify `npm run typecheck` passes
- [ ] 3.10 Wrap every port call so a thrown error becomes the matching failure
      event rather than an unhandled rejection; verify `npm run test` passes
      with a case per port that a throwing port is recorded as a failure
- [ ] 3.11 Isolate listeners: notify each inside its own guard so one failing
      neither breaks the runtime nor stops the others; verify `npm run test`
      passes with a case that the second listener is still told
- [ ] 3.12 Confirm the runtime decides no rule: grep the module for any
      comparison against an agent status, a round phase or an order status
      outside the legit check the port signature forces, and verify there is
      none

## 4. The fake services, in the dev layer

- [ ] 4.1 Add `web/src/dev/fake-services.ts` with the three stand-ins,
      configurable per agent as legit, villain, stranger or unreachable, plus
      payment-failure and delivery-failure settings and a fail-once-then-succeed
      delivery; verify `npm run typecheck` passes
- [ ] 4.2 Add the gated delay: answers resolve when the test releases them, with
      no timer and no clock; verify `npm run typecheck` passes
- [ ] 4.3 Verify `npm run test` passes with cases that legit passes, a villain
      fails as villain, an unreachable service answers unavailable revealing no
      role, and two identically configured stand-ins answer identically
- [ ] 4.4 **The obligation recorded by the service interfaces change**: verify
      `npm run test` passes with cases that an agent whose claimed on-chain
      token is absent is failed revealing stranger, and that this holds even
      when that agent is configured as legit
- [ ] 4.5 Verify `npm run test` passes with cases that a payment set to fail
      reports a failure and no receipt, a delivery set to fail reports a failure
      and no delivery, and a fail-once delivery succeeds on the second attempt
- [ ] 4.6 Verify `npm run test` passes with a case that a gated answer is in
      progress until released and then answers immediately
- [ ] 4.7 Prove the fakes cannot be reached from production code: temporarily
      import a fake from `web/src/services/`, confirm `npm run lint` refuses it
      on the boundaries rule, record the error text in the change, then delete
      the temporary import and verify `npm run lint` passes
- [ ] 4.8 Prove the fakes are absent from the production build: run the web
      build and grep `web/dist` for a sentinel string unique to the fakes,
      confirming zero matches while the production code is present

## 5. Whole rounds, end to end

Each of these drives the runtime with the fakes from `web/src/dev/`, and each
ends with `npm run test` passing.

- [ ] 5.1 Buy from the legit agent and collect: request, choose, arrive, pick,
      verify, pay, the delivery arrives by itself, collect
- [ ] 5.2 Catch a villain, then buy from the legit agent in the same round
- [ ] 5.3 An outage, then a successful retry of the verification
- [ ] 5.4 A payment failure, then paying again successfully in the same round
- [ ] 5.5 A delivery failure, a free retry, then collect
- [ ] 5.6 Send everyone away and finish with no order recorded
- [ ] 5.7 Pay, end the round, then the delivery arrives and is collected after
      the round is over
- [ ] 5.8 Start a new round while an earlier order is still delivering, and
      collect the earlier order afterwards
- [ ] 5.9 Double-click Pay: the payment port is called exactly once, and the
      second press is refused
- [ ] 5.10 Double-click retry and collect: the delivery port is called exactly
      once each
- [ ] 5.11 The core rule through the runtime: paying an unverified agent is
      refused, and no payment is attempted

## 6. Wire-up and integration check

- [ ] 6.1 Re-export the runtime from `web/src/services/index.ts`, and confirm
      `main.ts` can build it and hand it to the UI as the game-layer interface
      without `ui` or `scene` naming `services`; verify `npm run typecheck`
      passes
- [ ] 6.2 Confirm the runtime reads no clock and uses no randomness: grep the
      services module and the fakes for `Date`, `now`, `Math.random`,
      `setTimeout` and `setInterval`, and verify there are no matches
- [ ] 6.3 Confirm the layer rules still hold: verify `npm run lint` passes with
      the boundaries rules unchanged, and that `scene` and `ui` import nothing
      from `services`
- [ ] 6.4 Confirm nothing out of scope crept in: grep the new modules for
      persistence, storage, arrival generation and delivery contents, and verify
      there are no matches
- [ ] 6.5 Run `npm run check` and verify it exits 0 across both workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.

### Noted for later

Orders do not survive a page reload. Nothing here persists the order book, so a
refresh loses every running order. That is out of scope by decision and wants a
change of its own.
