# Tasks

## 1. The twelfth event kind

- [x] 1.1 Add the `verification-unavailable` event to `web/src/game/event.ts`
      as a `type` alias carrying the round, the agent and a plain-text reason,
      and add it to the event union; verify `npm run typecheck` fails only on
      the exhaustiveness assertion, which is the signal the next task fixes
- [x] 1.2 Add the new kind to `GAME_EVENT_TYPES`; verify `npm run typecheck`
      passes, which proves the exhaustiveness assertion is satisfied in both
      directions
- [x] 1.3 Update `web/src/game/event.test.ts` for twelve kinds: add a sample of
      the new kind to the mapped sample record and correct the count assertion;
      verify `npm run test` passes and the existing eleven assertions are
      otherwise untouched
- [x] 1.4 Add unit tests asserting the new event names its agent, carries a
      reason, states no role and no pass/fail outcome, and is a different kind
      from verification-finished; verify `npm run test` passes

## 2. Round state and its starting value

- [x] 2.1 Add `web/src/game/round-state.ts` with the `AgentStatus` literal
      union, the read-only `RoundState` as `type` aliases (round, phase, chosen
      service, ordered agents with status), and its `JsonValue` assertion;
      verify `npm run typecheck` passes
- [x] 2.2 Add the pure starting-state function taking a round number; verify
      `npm run test` passes with cases that it starts on the first step, with
      no service chosen and no agents present
- [x] 2.3 Add a unit test asserting a round state round-trips through JSON
      unchanged; verify `npm run test` passes

## 3. The decision function and the fixed reason codes

- [x] 3.1 Add the `RejectionReason` literal union and the result type
      (accepted with a new state, or rejected with a reason) as `type` aliases,
      plus the result's `JsonValue` assertion; verify `npm run typecheck`
      passes
- [x] 3.2 Add the decision function handling all twelve event kinds
      exhaustively, with checks in the fixed order from design.md — round
      number, then step order, then the event's own preconditions; verify
      `npm run typecheck` passes
- [x] 3.3 Prove the function is exhaustive over event kinds: temporarily remove
      one kind's branch, confirm `tsc` rejects the function for a missing
      return or unhandled case, record the error text in the change, then
      restore it and verify `npm run typecheck` passes
- [x] 3.4 Add unit tests asserting the input state is never modified on accept
      and on reject, and that a refusal is a returned value with nothing
      thrown; verify `npm run test` passes

## 4. The rules, each with its own tests

- [x] 4.1 Wrong round: verify `npm run test` passes with a case that an event
      carrying a different round number is refused as `wrong-round`, whatever
      else the event says
- [x] 4.2 Step order: verify `npm run test` passes with a case that a payment
      while still choosing a service is refused as `out-of-order`, and a case
      that an agent arriving during the verify step is **not** refused
- [x] 4.3 The phase never moves backwards on an earlier-step event: verify
      `npm run test` passes with a case that an accepted earlier-step event
      leaves the phase where it was
- [x] 4.4 Picking and verifying: verify `npm run test` passes with cases that an
      unknown agent is `agent-not-present`, an arrived agent can be picked and
      the phase moves to verify, and an already-judged agent is refused
- [x] 4.5 Verification outcome ordering: verify `npm run test` passes with cases
      that finished or unavailable without a prior start for that agent is
      `verification-not-started`, and that the outcome is accepted for the
      agent being verified
- [x] 4.6 The core rule: verify `npm run test` passes with cases that payment is
      accepted for the agent whose verification passed, and refused as
      `not-verified` for a different agent in that same round — set up with one
      agent passed and another not, since the pay step is only reachable after
      a pass
- [x] 4.7 One payment per round: verify `npm run test` passes with a case that a
      second payment is refused as `already-paid`, including when it names a
      different agent
- [x] 4.8 An outage is not a verdict: verify `npm run test` passes with cases
      that the agent is recorded as neither passed nor failed, that verification
      can be started again for it, and that paying it is still refused as
      `not-verified`
- [x] 4.9 A failed verification returns to picking: verify `npm run test` passes
      with cases that the phase goes back to pick-agent, and that another agent
      that has arrived can then be picked, so the round does not dead-end
- [x] 4.10 Delivery ordering: verify `npm run test` passes with cases that a
      delivery before any payment is `not-paid`, a delivery after payment is
      accepted, a collection before any delivery is `not-delivered`, and a
      collection after delivery is accepted
- [x] 4.11 Out-of-scope events: verify `npm run test` passes with cases that
      sending an agent away and finishing a round are both refused as
      `rule-not-defined`, rather than accepted with the state unchanged
- [x] 4.12 Add a test that walks a whole successful round end to end — request,
      service, arrival, pick, verify started, passed, payment, delivery,
      collection — asserting every step is accepted and the phase follows
      `ROUND_STEPS`; verify `npm run test` passes

## 5. Wire-up and integration check

- [x] 5.1 Re-export the round state, the reason codes, the result type and both
      functions from `web/src/game/index.ts`; verify `npm run typecheck` passes
- [x] 5.2 Confirm the state machine calls no port and reads no clock: grep the
      new modules for the three port names, for `Date`, `now` and `Math.random`,
      and verify there are no matches
- [x] 5.3 Confirm nothing out of scope crept in: grep the new modules for any
      rule about sending an agent away or ending a round beyond the
      `rule-not-defined` refusal, and for any hard-coded number of agents, and
      verify there are none
- [x] 5.4 Confirm the step order is read from `ROUND_STEPS` rather than
      restated: grep the new modules for a second literal list of the six steps
      and verify there is none
- [x] 5.5 Confirm `game` still imports only `shared` and its own modules:
      verify `npm run lint` passes with the boundaries rules unchanged
- [x] 5.6 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Compiler output from the temporary probes, recorded before the probe code was
removed.

Task 1.1 — adding the twelfth kind to the union breaks exactly the two guards
that exist to catch it, and nothing else:

```
event.test.ts: error TS2741: Property '"verification-unavailable"' is missing in type
  … but required in type { readonly "round-requested": RoundRequested; … }
event.ts:      error TS2344: Type 'false' does not satisfy the constraint 'true'.
```

Task 3.3 — removing the `delivery-collected` branch is caught by the
exhaustiveness guard at the end of the switch:

```
error TS2322: Type 'DeliveryCollected' is not assignable to type 'never'.
```

A second probe simulated a thirteenth event kind. Three independent guards
fired, so a new kind cannot be added without deciding its step and its rule:

```
round-state.ts: error TS2741: Property '"probe-13th"' is missing in type … EVENT_STEP
event.test.ts:  error TS2741: Property '"probe-13th"' is missing in type … SAMPLES
round-state.ts: error TS2322: Type 'Probe13th' is not assignable to type 'never'.
```

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.

### Carried to the follow-up change (sending away and round end)

The `rule-not-defined` refusal and its two tests in task 4.11 are placeholders
with a deliberate expiry. The change that adds sending agents away and the end
of a round MUST replace them with real rules and delete that reason code if
nothing else needs it, rather than leaving a refusal that silently blocks two
events the game depends on.
