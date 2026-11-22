# Design

## Context

See proposal.md — Why, and its two sections on the earlier decision this change
reverses and on where the new checks sit. The relevant existing state:

- `round-state.ts` holds `AgentStatus` (nine statuses), `RoundState`, the
  eleven-code `RejectionReason` union, `createRoundState` and `applyEvent`.
- Two mechanisms exist purely to make the placeholder explicit:
  `RULES_NOT_DEFINED_FOR` and the `JudgedEvent` type that excludes those kinds
  from `EVENT_STEP` and the switch. Both go away.
- `RoundPhase` in `round.ts` already includes `'round-finished'`, so the
  finished phase needs no new type.
- Checks run in a fixed order, and a `never` guard at the end of the switch
  forces every judged event kind to have a branch.

## Goals / Non-Goals

**Goals:**

- Make "nothing blocks a dismissal" true by construction rather than by a list
  of exceptions, so no future rule can quietly start blocking it.
- Give the UI the two questions it will ask, so it never re-derives a rule.

**Non-Goals:**

- Any automatic departure. No path in this change removes an agent except the
  player's dismissal.
- Any rule about confirming a dismissal. That is a UI decision.

## Decisions

### A dismissed agent keeps its place in the list with a `sent-away` status

`AgentStatus` gains `sent-away`, and "present" means any status other than that.
A dismissed agent is not spliced out of the agents list.

Alternative considered: delete the agent from the list. Rejected — a later event
naming it would then resolve to `agent-not-present`, collapsing "the round never
met this agent" and "you dismissed this agent" into one answer. The spec requires
those two refusals to differ, and the log and the UI both want the distinction.
Keeping the entry also means the arrival-order list stays a complete record of
who was ever in the round.

### `deliveryCollected` is added to the round state, reversing an earlier decision

The previous change recorded that progress lives only in agent statuses, with no
parallel flag, because two sources of truth could disagree in a state that gets
logged forever. Dismissal invalidates the premise: setting an agent to
`sent-away` destroys the fact that it had collected, so the agents list is no
longer a source of truth for "did this round deliver?" at all.

`RoundState` therefore gains `readonly deliveryCollected: boolean`, set when a
collection is accepted and never unset. It is the only record of that fact, not
a second one — which is precisely the condition the earlier decision was
protecting.

Alternative considered: remember each dismissed agent's previous status so the
fact stays derivable. Rejected — it makes every status read two-step, and it
answers the question with history nobody else needs.

### A kind may declare itself not step-bound, keeping the guard that every kind declares something

`EVENT_STEP` becomes a map over **every** event kind, with values
`RoundStep | 'not-step-bound'`. Sending away is allowed at any step by rule, and
finishing is governed by its own preconditions rather than by position, so both
map to `not-step-bound`; the step-order check skips them.

This keeps the guard the previous change relied on: the mapped type still covers
`GameEvent['type']` in full, so a thirteenth kind cannot be added without
deciding its step or explicitly exempting it. `RULES_NOT_DEFINED_FOR`,
`UnruledEventType` and `JudgedEvent` are deleted, and the switch now has a real
branch for all twelve kinds with the `never` guard unchanged.

Alternative considered: give sending away the earliest step and finishing the
last, so the existing comparison happens to pass. Rejected for finishing — it
would refuse a finish at the picking step as out-of-order, contradicting the
rule that a round may finish once everyone has gone. Rejected for sending away
too, because "position 1 so the check can never fire" encodes an intention the
reader has to reverse-engineer.

### Where the two new checks sit in the fixed order

```
1. wrong round
2. the round has already finished     ← new
3. step order (skipped when not step-bound)
4. the event's own preconditions
     a. agent looked up               → agent-not-present
     b. agent was sent away           ← new
     c. status and ordering rules
```

A finished round is checked second because it accepts nothing at all, so its
reason must win over every other — including over an event that would have been
refused anyway, which the spec states as a scenario.

`agent-sent-away` as a reason sits immediately after the lookup and before any
status rule, so a dismissal is reported as a dismissal rather than as a wrong
status. Putting it later would have a late verification result refused as
`verification-not-started`, which is true but unhelpful.

### The helpers and the rules read the same predicates

Two small predicates — "is this agent present" and "has the round reached
picking" — are written once and used by both `applyEvent` and the two helpers.
The helpers are therefore not a parallel implementation of the rules; they are
the same predicates asked a different way.

A test asserts the agreement directly: for a set of rounds, the helper's answer
matches what applying the matching event actually does. That is the test that
would catch a future change updating one and not the other.

### Dismissing the last agent leaves the phase alone

Returning to picking exists so the player can choose someone else. With nobody
left there is nobody to pick, so the phase stays where it is and the round
becomes finishable instead. Forcing a return to picking would show the player a
picking step with an empty list.

## Risks / Trade-offs

- **`round-finished` is both an event kind and a phase value** → Unavoidable and
  already true in `round.ts`. The accepted event sets the phase of the same name,
  which reads naturally; the risk is only to a reader skimming, and the check
  that a finished round accepts nothing is keyed on the phase, not the kind.
- **Reversing a recorded decision one change later** → Stated in the proposal
  with the reason rather than quietly done, so the next reader sees why the
  original rationale stopped applying instead of finding two contradictory
  design notes.
- **Dismissed agents accumulate in the list** → By design; the list is the
  record of who was in the round. No number of agents is assumed anywhere, so
  there is no bound to breach.
- **Removing `rule-not-defined` narrows the reason union** → Anything matching
  on it exhaustively will fail to compile, which is the desired outcome: only
  the two placeholder tests referenced it, and they are being rewritten.

## Open Questions

- Whether the finished state should record *why* a round ended beyond whether a
  delivery was collected — for example distinguishing "caught every impostor"
  from "lost interest". Safely deferrable: it adds a field, changes no
  requirement and no task here, and the case for it only becomes real once
  something summarises finished rounds to the player.
