# Tasks

## 1. State and reason codes

- [x] 1.1 Add `sent-away` to `AgentStatus` and
      `readonly deliveryCollected: boolean` to `RoundState`, and set it in
      `createRoundState`; verify `npm run typecheck` passes and the existing
      round-state tests still pass unchanged apart from the starting-state case
- [x] 1.2 Update the starting-state test to assert no delivery has been
      collected; verify `npm run test` passes
- [x] 1.3 Replace `rule-not-defined` in `RejectionReason` with the four new
      codes — the round has already finished, the agent was sent away, agents
      are still present, and the round has not reached picking; verify
      `npm run typecheck` fails only where the removed code was referenced,
      which is the signal the placeholder tests must be rewritten
- [x] 1.4 Add a unit test asserting a round state carrying a sent-away agent
      and a collected delivery still round-trips through JSON unchanged; verify
      `npm run test` passes

## 2. Removing the placeholder machinery

- [x] 2.1 Delete `RULES_NOT_DEFINED_FOR`, `UnruledEventType` and `JudgedEvent`,
      and widen `EVENT_STEP` to a map over every event kind with values
      `RoundStep | 'not-step-bound'`, mapping sending away and finishing to
      `not-step-bound`; verify `npm run typecheck` passes
- [x] 2.2 Skip the step-order check for a not-step-bound kind, and remove the
      now-dead `round-finished` branch in the later-step helper, since a
      finished round is refused earlier; verify `npm run typecheck` passes
- [x] 2.3 Prove the step guard still bites: temporarily add a thirteenth event
      kind, confirm `tsc` rejects both the `EVENT_STEP` map for the missing
      entry and the switch's exhaustiveness guard, record the error text in the
      change, then remove it and verify `npm run typecheck` passes
      — **commit or stash before this probe; never `git checkout` over
      uncommitted work**

## 3. Sending an agent away

- [x] 3.1 Add the send-away branch: look up the agent, refuse an unknown agent
      as not present and an already-dismissed one as sent away, otherwise set
      its status to `sent-away`; verify `npm run typecheck` passes
- [x] 3.2 Verify `npm run test` passes with cases that an arrived agent, an
      agent mid-verification, and a paid agent whose delivery was not collected
      can all be sent away, and that an unknown agent is refused as not present
- [x] 3.3 Add the sent-away precondition to every event that names an agent,
      placed immediately after the lookup and before any status rule; verify
      `npm run test` passes with a case that a verification result arriving
      after a dismissal is refused as sent away, not as verification-not-started
- [x] 3.4 Verify `npm run test` passes with cases that dismissing the same
      agent twice is refused as sent away, and that a dismissal and a
      never-seen agent produce two different refusals
- [x] 3.5 Return the phase to pick-agent when the dismissed agent was the one in
      play and other agents remain present; verify `npm run test` passes with
      cases for the return, for picking someone else afterwards, and for the
      last agent leaving the phase where it is
- [x] 3.6 Verify `npm run test` passes with a case that an agent whose delivery
      was collected is still present, since nothing removes an agent but a
      dismissal

## 4. Finishing the round

- [x] 4.1 Add the finish branch: refuse while any agent is present, refuse
      before the picking step has been reached, otherwise set the phase to
      finished; verify `npm run typecheck` passes
- [x] 4.2 Verify `npm run test` passes with cases that finishing is refused as
      agents-still-present while anyone remains, and accepted once everyone has
      been sent away past the picking step
- [x] 4.3 Verify `npm run test` passes with cases that finishing is refused as
      not-reached-picking both immediately after the round was requested and
      while a service has not yet been chosen — not merely because nobody is
      present
- [x] 4.4 Verify `npm run test` passes with cases that a round finishes
      recording no delivery after every agent was caught or dismissed, and
      records a collected delivery even when the agent that collected was then
      sent away
- [x] 4.5 Add the already-finished check immediately after the round-number
      check; verify `npm run test` passes with cases that any event after the
      end is refused as already-finished, including a second finish, and that
      an event which would have been refused for another reason still reports
      already-finished
- [x] 4.6 Replace the two placeholder tests that asserted `rule-not-defined`
      with the real rules above, rather than deleting them; verify
      `npm run test` passes and no test references the removed code

## 5. The two helpers for the UI

- [x] 5.1 Extract the "is this agent present" and "has the round reached
      picking" predicates so `applyEvent` and the helpers share them; verify
      `npm run typecheck` passes
- [x] 5.2 Add the helper listing which present agents can be sent away now;
      verify `npm run test` passes with a case that it names exactly the agents
      still present whatever their status, excluding dismissed ones
- [x] 5.3 Add the helper answering whether the round can finish now; verify
      `npm run test` passes with cases for agents still present, for everyone
      gone past picking, and for a round that has not reached picking
- [x] 5.4 Add a test that the helpers agree with `applyEvent` across a set of
      rounds — for each one, the helper's answer matches whether the matching
      event is actually accepted; verify `npm run test` passes

## 6. Wire-up and integration check

- [x] 6.1 Re-export anything newly public from `web/src/game/index.ts`; verify
      `npm run typecheck` passes
- [x] 6.2 Confirm nothing removes an agent except a dismissal: grep the module
      for any list filtering or splicing of agents outside the send-away branch
      and verify there is none
- [x] 6.3 Confirm the module still calls no port and reads no clock: grep for
      the three port names, `Date`, `now`, `Math.random`, `async`, `await` and
      `Promise`, and verify there are no matches
- [x] 6.4 Confirm no rule was added about confirming a dismissal and no agent
      count was hard-coded: grep for confirmation wording and numeric
      comparisons on the agents list, and verify there are none
- [x] 6.5 Confirm `rule-not-defined` is gone from the codebase: grep the whole
      of `web/src` and verify there are no matches
- [x] 6.6 Confirm `game` still imports only `shared` and its own modules:
      verify `npm run lint` passes with the boundaries rules unchanged
- [x] 6.7 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Task 1.3 — removing `rule-not-defined` from the union broke exactly the three
places that referenced it, and nothing else. The two in the test file were the
placeholder tests, which is the signal task 4.6 acted on:

```
round-state.test.ts(391,7):  error TS2345: Argument of type '"rule-not-defined"'
  is not assignable to parameter of type 'RejectionReason'.
round-state.test.ts(398,80): error TS2345: (same)
round-state.ts(202,21):      error TS2345: (same)
```

Task 2.1 — widening `EVENT_STEP` over every event kind immediately demanded the
two entries the placeholder had excluded, which is the guard working:

```
error TS2739: Type '{ ... }' is missing the following properties from type
  '{ readonly "round-finished": ...; readonly "agent-sent-away": ...; ... }':
  "round-finished", "agent-sent-away"
```

Task 2.3 — the guard still bites after the widening. A thirteenth event kind
produced three independent errors, so a new kind cannot be added without
deciding its step and giving it a rule:

```
round-state.ts(116,7):  error TS2741: Property '"probe-13th"' is missing … EVENT_STEP
event.test.ts(13,7):    error TS2741: Property '"probe-13th"' is missing … SAMPLES
round-state.ts(455,13): error TS2322: Type 'Probe13th' is not assignable to type 'never'.
```

Per the standing rule, the work was committed before this probe, so reverting it
with `git checkout` could not discard anything.

### Deviations worth noting

- **Task 6.5** greps `web/src` for `rule-not-defined` and expects no matches.
  There is exactly **one**, in a comment in `round-state.test.ts` recording that
  the two placeholder tests were replaced rather than deleted — which the spec's
  Migration note calls for. No code references the removed reason code.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
