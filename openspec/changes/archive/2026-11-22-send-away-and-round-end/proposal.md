# Proposal

## Why

The state machine enforces every rule about getting a service — and nothing
about the player's control over who is in the round, or how a round ends. Both
gaps are currently filled by a placeholder refusal that was written to expire:
sending an agent away and finishing a round are refused on the grounds that no
rule exists for them. Two tests assert that refusal precisely so this change has
something failing to replace rather than an accidental acceptance to discover.

Two promises depend on closing the gap:

- **The player is always in full control.** Agents never leave on their own, and
  nothing may stand between the player and dismissing one — not a payment in
  flight, not an uncollected delivery.
- **A round must be able to end honourably with nothing bought.** Catching every
  impostor and paying nobody is a win, not a dead end. Today such a round cannot
  be finished at all.

## What Changes

- **Sending away becomes a real rule, and the only way an agent leaves.** Any
  agent present can be sent away at any step whatever its status, including a
  paid agent whose delivery has not been collected. No condition blocks it.
- **A sent-away agent is gone for the rest of the round.** Any later event about
  it is refused — a late verification result arriving after dismissal cannot
  reanimate it.
- **Dismissing the agent being picked or verified returns the round to picking**
  when other agents remain, so the round never strands itself.
- **Finishing becomes a real rule**: accepted only when no agents remain present
  and the picking step has been reached, so a round that has not yet met anyone
  cannot finish immediately.
- **A round may finish with or without a delivery**, and the finished state
  records which.
- **After a round has finished nothing more is accepted** for that round.
- **Two pure helpers for the UI**: which present agents can be sent away right
  now, and whether the round can finish now. They live here so no UI re-derives
  a rule.
- Four new reason codes join the fixed union; the placeholder code and its
  requirement are removed.

Out of scope and unchanged: no service is called, no clock is read, no UI, no
Concordium code. No agent leaves by itself — a collected agent stays until the
player sends it away. No number of agents is assumed. Whether the UI confirms
before dismissing a paid agent with an uncollected delivery is a UI decision,
and no rule here speaks to it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `round-progression`: the placeholder requirement is removed and replaced by
  real rules for sending away and for finishing; the starting-state requirement
  gains the new thing the state records. `game-events` is **not** modified —
  both event kinds already exist in the vocabulary, and the finished state
  records the delivery, so no event changes shape.

## Impact

- **Code**: `web/src/game/round-state.ts` and its tests. The two placeholder
  tests are replaced by real ones rather than deleted.
- **Dependencies**: none added.
- **Later changes**: the hash-chained log records these states and refusals; the
  UI calls the two helpers instead of re-deriving when a dismissal or a finish
  is possible.

## The earlier decision this change has to reverse

`round-state-machine`'s design recorded that **progress lives only in each
agent's status, with no parallel paid or delivered flag**, because two sources of
truth could disagree and the state is logged, so a contradiction would be
preserved forever.

Sending away breaks that. A dismissed agent's status becomes sent-away, which
destroys the record that it had collected a delivery — so "did this round
deliver?" can no longer be read off the agents at all. The finished state
therefore needs its own record of whether a delivery was collected.

This is not the duplicate flag that decision warned against: the agent statuses
are no longer a source of truth for that fact, because dismissal erases them.
The new field is the only record, not a second one.

## Impact on the existing check order

The check order stays as it was — round number, then step order, then the
event's own preconditions — with two insertions, documented in design.md:

- **A finished round is checked immediately after the round number**, before
  anything else, because a finished round accepts nothing at all.
- **"This agent was sent away" is a precondition**, checked right after the
  agent is looked up and before any status rule, so dismissal is reported as
  dismissal rather than as a wrong status.

Neither event is tied to a step: sending away is allowed at any step by rule,
and finishing is governed by its own preconditions rather than by position. The
guard that forces every event kind to declare a step is kept by letting a kind
declare itself not step-bound, so a new kind still cannot be added without a
decision.

### Recorded assumptions

None touches the open decisions.

- **A sent-away agent stays in the state with a sent-away status** rather than
  being deleted from the list. "Present" means not sent away. Deleting would
  make a later event about it read as an agent that never arrived, losing the
  difference between "never met" and "you dismissed them" — a difference the log
  and the UI both want.
- **The four new codes** are: the round has already finished; this agent was
  sent away; agents are still present; and the round has not reached picking.
- **Dismissing the last agent leaves the phase where it is**, rather than
  returning to picking, since there is nobody to pick. The round becomes
  finishable instead.
- **The delivery-collected record is never unset**, including when the agent
  that collected is later sent away. It records what happened in the round, not
  who is still in it.
