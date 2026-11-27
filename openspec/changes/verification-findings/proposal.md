# Proposal

## Why

The server now says exactly why an agent failed — `hash_matches_on_chain` did
not hold, with an issue naming the mismatch — and **nothing can see it.** The
checks reach the browser, the runtime reads the result, and then the result goes
out of scope: `verifyAgent` keeps it in a local variable, dispatches an event
carrying only `passed` or `failed`, and forgets the rest.

So the harness can show that an agent failed and never why, which is the one
thing a player will ask. The Agent Card is specified to show the checks ticking
off; it cannot, today, because the information does not survive the runtime.

This is the smallest change that fixes it: the runtime keeps each agent's latest
result and offers it through the interface the UI already uses.

## What Changes

- **The runtime keeps each agent's latest verification result**, with its checks
  and issues, or its reason when the check could not be run.
- **It is readable through the game-layer runtime interface**, beside the round,
  the orders and what is in flight — so `scene` and `ui` can reach it without
  naming `services`, exactly as they reach everything else.
- **The dev page shows it in the agents readout** — `failed: hash_matches_on_chain`
  beside the agent's status, and for an outage the reason with no checks.
- **The event vocabulary does not change.** `verification-finished` still
  carries only `passed` or `failed`, as it should: it is a recordable fact about
  the round, and whether the log keeps the checks is the log change's decision,
  not this one's.

Out of scope: the hash-chained log, any player-facing screen, payment,
delivery, and persisting anything.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `round-runtime`: gains the rule that the latest verification result for each
  agent is kept and readable — and the rule that keeping it changes no state the
  rules decide. Today the interface exposes the round, the orders and what is in
  flight; a verification's findings are a fourth thing a screen needs and cannot
  get.
- `dev-round-page`: the agents readout gains the finding, so the harness can
  answer "why did that fail?" without the console.

## Impact

- **Code**: `web/src/services/round-runtime.ts` keeps a map of agent to latest
  result; `web/src/game/round-runtime.ts` adds one reader to the interface; the
  dev page's readout prints it. Tests in `dev` and for the page.
- **Dependencies**: none. The types are already in
  `@voxel-guard/shared-types`.
- **No `server/` change**, and **no change to the event vocabulary** — the
  server already sends the checks, and the fifteen event kinds stay fifteen.

### Why not put the checks in the event

Tempting, and wrong for two reasons.

The events are the hash-chained log's content, and **what the log records is a
decision that belongs to the log change** — it may want the checks, or may want
them summarised, or may deliberately not want a third party's wording in a
tamper-evident record. Adding them to the event now would make that decision by
accident, in a change about a readout.

And `game-events` has a requirement that every event is recordable plain data,
with a compile-time proof. The checks satisfy it, so this is not a technical
obstacle — which is exactly why it is worth being deliberate rather than
opportunistic.

The findings are therefore **runtime state, like what is in flight**: derived
from a service's answer, useful to a screen, not part of what happened in the
game. That is the same shape and the same justification as `inFlight`.

### Recorded assumptions

- **Latest, not a history.** One result per agent, replaced when it is verified
  again. A history of attempts is already a deferred question in the handoff and
  nothing here needs it.
- **Kept per agent, cleared with the round.** A new round starts with no
  findings, as it starts with no agents. An agent sent away keeps its finding
  until then, because the round still lists it.
- **Only an accepted result is kept.** A result the rules refuse — a late answer
  for an agent sent away mid-check, or one arriving after its round finished —
  stores nothing. Otherwise the findings could say an agent failed a check while
  the round says that agent was never verified at all, and two readouts
  disagreeing is worse than one missing.
- **An outage is kept too**, with its reason and no checks — so the harness can
  show "could not be checked, because…" rather than silence. It still
  establishes no role: the result is read for display, never for a verdict.
- **The reader returns a plain record** of agent id to result, the same shape as
  the order book, so a screen can look one up without searching a list.
- **The runtime still decides no rule.** The findings are written where the
  in-flight sets are written, announced the same way, and no decider reads them.
