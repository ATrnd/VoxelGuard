# Proposal

## Why

Six capabilities now describe a round — its steps, its events, its agents, its
ports — and not one of them says what may happen when. Every core rule the game
promises lives in that gap:

- **No payment without a passed verification.** The payment port already refuses
  an agent that is not typed legit, but nothing stops a payment event for an
  agent whose verification failed, was never run, or belongs to another round.
- **The round must never get stuck.** Catching a villain has to leave the player
  able to pick someone else, or the game dead-ends on success.
- **An outage must not read as a verdict.** `agent-verification` says so; today
  nothing acts on it.

Until these are one pure function, each rule would be re-implemented by every
caller that happens to need it, and none of them would be testable in isolation.
A pure decision function makes every rule a unit test and makes a rejection
something the log can record and the UI can later translate.

## What Changes

- **One pure decision function** taking the current round state and an event,
  returning either accepted with a new state, or rejected with a reason code.
  Rejection is a value; nothing is thrown. The input state is never modified.
- **A pure starting-state function**, so tests and the real game begin a round
  identically.
- **Round state** as read-only plain serializable data: the round number, the
  current phase, the chosen service, and the agents present with each one's
  status.
- **Reason codes as a fixed string literal union**, so tests assert them, the
  log records them, and the UI maps them to friendly messages later. No free
  text.
- The rules below, each with tests: wrong round rejected; an event belonging to
  a later step rejected; only an arrived agent picked or verified; a
  verification outcome only after that agent's verification started; payment
  only for the agent whose verification passed this round; one payment per
  round; an unavailable check leaving the agent unverified and retryable; a
  failed verification returning the round to picking; delivery only after
  payment, and collection only after delivery.

The state machine calls **no** port. A later runtime calls verify, pay and
deliver, and feeds the resulting events in.

Out of scope, deliberately: sending agents away and when a round ends — both
belong to the follow-up change. How many agents arrive per round is not
hard-coded, and whether a paid agent leaves by itself stays undecided.

## Capabilities

### New Capabilities

- `round-progression`: what may happen when in a round — which event is allowed
  in which phase and for which agent, what the resulting state is, and why an
  event was refused. The rules for sending an agent away and for ending a round
  join this capability in the follow-up change.

### Modified Capabilities

- `game-events`: gains a twelfth event kind for a verification that could not
  run. See below — this is the gap this change had to surface.

## The gap in the event vocabulary

The rule "an unavailable check is not a verdict" **cannot be expressed with
today's events**, and this is a genuine inconsistency between two archived
capabilities rather than an oversight in this change's scope:

- `agent-verification` requires a verification result to report **three**
  outcomes: passed, failed, or unavailable.
- `game-events`, written earlier, requires the verification-finished event to
  report **only pass or fail**, and the event carries exactly that.
- Nothing in the event vocabulary mentions an unavailable check at all.

So a runtime that received an unavailable result would have no event to raise,
the state machine could never learn of it, and both the retry rule and the
`check unavailable` agent status would be untestable.

This change therefore adds a **twelfth event kind** for a verification that
could not run, alongside verification-finished rather than inside it. A finish
means a verdict was reached; an outage is not a finish, so the existing
requirement that verification-finished reports only pass or fail stays true and
untouched. What changes in `game-events` is the list of known event kinds, plus
a new requirement describing what the new event says.

## Impact

- **Code**: new module under `web/src/game/` plus its tests; the event union,
  the known-kinds list and the event tests gain the twelfth kind. `game` imports
  only `shared` and its own modules, matching the boundaries lint already
  enforces.
- **Archived code touched, explicitly**: `web/src/game/event.ts` and
  `event.test.ts`. The compile-time exhaustiveness assertion and the test's
  mapped sample type will both fail until the new kind is added everywhere —
  that is the mechanism that makes this safe rather than a hunt.
- **Dependencies**: none added.
- **Later changes**: the follow-up adds sending away and round end to
  `round-progression`; the runtime wires the ports to this function; the
  hash-chained log records both accepted events and rejection reasons.

### Recorded assumptions

None touches the open decisions: no number of agents is hard-coded, and nothing
says whether a paid agent leaves by itself.

- **Only a *later* step is rejected, never an earlier one.** This is read
  literally from the request, and it is load-bearing: agents may keep arriving
  after the round has moved on, and a verification may be retried. Rejecting
  earlier-step events would break both.
- **Events whose rules are out of scope are rejected with a reason code saying
  no rule is defined yet**, rather than accepted with the state unchanged. The
  function must answer for every event kind, and silently accepting
  agent-sent-away or round-finished would let a round "finish" with no payment —
  a far worse default than an explicit refusal the follow-up change replaces.
- **Checks run in a fixed order** — wrong round, then step order, then the
  event's own preconditions — so the reason code for an event that breaks two
  rules at once is predictable and testable.
- **Verification may be started again from a picked or unavailable agent, but
  not from one already judged.** A villain already caught is not re-verifiable;
  the player picks someone else.
- **A duplicate arrival is rejected** rather than ignored, so the agent list
  cannot silently gain two entries for one agent.
- **The agents present are an ordered list, not a lookup table**, so arrival
  order survives for whatever later displays them. Order plays no part in any
  rule here.
- **The phase after a collected delivery stays at receive.** Advancing past it
  is the round-end question, which is explicitly out of scope.
