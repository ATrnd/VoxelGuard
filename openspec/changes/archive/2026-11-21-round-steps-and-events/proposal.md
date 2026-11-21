# Proposal

## Why

The round is the product: six numbered steps the player walks through, and a
record of what happened along the way. Two things have to exist before anything
can drive or display that journey — the steps themselves, in order, so the
roadmap can show "3 of 6" and what comes next; and the events, so every action
is a value that can later be written to the hash-chained log.

Both are currently undefined, so the state machine, the roadmap and the log
would each invent their own vocabulary for the same journey. Worse, the log
cannot be retrofitted: if events are not plain serializable data from the start,
hash-chaining them later means rewriting every producer.

## What Changes

- **Round steps**: the six steps as a string literal union in fixed order —
  `request`, `choose-service`, `pick-agent`, `verify`, `pay`, `receive` — plus
  a `round-finished` state reached after `receive`.
- Two pure helpers: a step's position (1 to 6) for the on-screen numbering, and
  what comes after a given step. Each gets a unit test.
- **Game events**: a discriminated union covering round requested, service
  chosen, agent arrived, agent picked, verification started, verification
  finished, payment made, delivery received, delivery collected, agent sent
  away, and round finished. Every event carries the round number; those that
  concern a specific agent carry its agent id.
- Every event value is read-only and plain serializable data — strings,
  numbers, booleans, null, arrays and plain objects only. No `Date`, no
  functions, no class instances. This is a stated requirement with both a
  compile-time constraint and a round-trip test, not a convention.
- Verification finished carries only whether it passed or failed. It does
  **not** carry the agent's role: revealing a role needs the verification
  result type, which arrives with the service interfaces change.
- Agent sent away is a player action that can apply to any agent at any time.
  There is deliberately **no** event for an agent leaving on its own.

Out of scope and deliberately absent: any rule about which event may follow
which (that is the state machine, a later change), services, UI, Concordium
formats, and age verification — age verification unlocks features rather than
being part of a round, so it gets its own change and no events here.

## Capabilities

### New Capabilities

- `round-steps`: the player's journey through a round as an ordered sequence —
  which steps exist, what order they come in, where a step sits in that order,
  and what follows it. Future requirements about labelling and progress display
  belong here.
- `game-events`: the vocabulary of things that happen in a round, and the
  guarantee that each one is plain serializable data fit to be recorded.
  Future requirements about the hash-chained log's envelope and ordering
  belong here.

### Modified Capabilities

None. `agent-identity` is reused as-is: events reference its `AgentId` without
changing any of its requirements.

## Impact

- **Code**: new files under `web/src/game/` plus their unit tests, and one
  generic `JsonValue` type added to `web/src/shared/` (see design.md). `game`
  imports only `shared` and its own agent types, matching the boundaries lint
  already enforces.
- **Dependencies**: none added.
- **Later changes**: the state machine consumes the steps and events without
  defining either; the hash-chained log wraps these event values; the service
  interfaces change adds the verification result that may establish a role.

### Recorded assumptions

Minor modelling calls made here rather than deferred. None touches the open
decisions: no automatic-leave event, delivery content stays opaque, and no
ordering rules are stated.

- **Events carry no timestamp.** Reading a clock is a side effect, and these
  helpers and values must stay pure, so time is not the event's business. The
  log's envelope records when it recorded. This keeps the "timestamps are ISO
  strings" rule satisfied by having none to get wrong.
- **The round number is a plain `number`**, not a branded type, even though the
  project brands agent identifiers. Branding is available later if round
  numbers and step positions get confused in practice.
- **Verification finished carries `'passed' | 'failed'`**, a literal union
  rather than a boolean, matching the project's preference for literal unions
  and reading unambiguously in a log.
- **Delivery events carry an opaque reference string.** What a delivery
  contains stays an open decision, so the event names it without describing it.
- **Which events carry an agent id**: agent arrived, agent picked, verification
  started, verification finished, payment made, delivery received, delivery
  collected, and agent sent away. Round requested, service chosen and round
  finished concern the round only.
