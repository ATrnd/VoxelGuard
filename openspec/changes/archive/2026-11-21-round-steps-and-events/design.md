# Design

## Context

See proposal.md — Why. The relevant existing state:

- `web/src/game/agent.ts` defines a phantom `Branded<T, Tag>` helper and
  `AgentId`, which events will reference. Note `Agent` there is declared as an
  `interface` — that detail matters below.
- `web/src/shared/index.ts` holds only `PROJECT_NAME` and `clamp`.
- `game` may import only `shared`, enforced by lint. Events can therefore
  reference `AgentId` (same layer) and anything added to `shared`, and nothing
  else.
- The repo compiles with `strict`, `exactOptionalPropertyTypes` and
  `verbatimModuleSyntax`.

## Goals / Non-Goals

**Goals:**

- Make "this event is recordable" a compile-time property, not a reviewer's
  job, since the hash-chained log cannot be retrofitted onto events that were
  never serializable.
- Keep the step order defined exactly once, so the position helper and the
  next-step helper cannot disagree.

**Non-Goals:**

- Any ordering rule between events. Nothing here says payment must follow
  verification; that is the state machine's job.
- Event construction helpers. The events are data shapes; whoever raises one
  builds it. Adding factories now would prejudge the state machine's API.

## Decisions

### A `JsonValue` type in `shared`, and events declared as type aliases

Serializability is expressed as a real constraint: a recursive `JsonValue` type
in `shared` (generic, dependency-free, exactly what that layer is for), and a
compile-time assertion that the event union satisfies it.

**Events must be declared as `type` aliases, not `interface`s.** This is not
style. TypeScript gives an implicit index signature to a type alias of an
object type but not to an interface, so an interface fails a
`{ readonly [k: string]: JsonValue }` constraint even when every one of its
fields is serializable. Verified before writing this:

```
type IfaceOk  = IfaceEvent  extends JsonValue ? true : false;  // false
type AliasOk  = AliasEvent  extends JsonValue ? true : false;  // true
```

The existing `Agent` is an `interface`, so the natural instinct here is wrong
and would produce a constraint that silently reports every event as
unserializable. The tasks therefore assert the positive case compiles, not just
that the negative case fails.

Two further results from the same probe, both load-bearing:

- `AgentId extends JsonValue` is **true**. The brand is a phantom property on a
  `string`, so branded ids are JSON-safe and survive the round trip as plain
  strings. Events can use `AgentId` without weakening the guarantee.
- An event carrying a `Date` is correctly rejected by the constraint, which is
  what makes the requirement enforceable rather than aspirational.

Alternatives considered:

- A runtime-only round-trip test. Rejected as the sole mechanism: it catches a
  bad event only if someone writes a test for that event. The type constraint
  covers the whole union at once. Both are used — the type catches the shape,
  the test catches an accidental non-plain value at runtime.
- A `structuredClone`-based check. Rejected: `structuredClone` happily handles
  `Date` and `Map`, which the log cannot, so it would pass things JSON drops.

### The step order lives in one array; both helpers derive from it

A single `readonly` tuple of the six steps in order is the only place the order
is written. `RoundStep` is derived from that tuple, and both the position and
next-step helpers read it. This makes the two helpers incapable of disagreeing,
and inserting a step later is a one-line change.

Alternative considered: a hand-written literal union plus separate lookup maps
for position and successor. Rejected — three places to keep in sync, and the
compiler would not catch them drifting apart.

### `RoundStep` and `RoundPhase` are different types

`RoundStep` is the six numbered steps. `RoundPhase` is `RoundStep |
'round-finished'`. The position helper accepts only a `RoundStep`, so asking
for the number of the finished state does not compile — the spec requires the
finished state not be one of the six numbered steps, and this makes that
structural rather than a runtime special case.

The next-step helper takes a `RoundStep` and returns a `RoundPhase`, so
advancing from `receive` yields `round-finished` with no error case and no
seventh step.

Alternative considered: one union of seven with a nullable position. Rejected:
it puts a "this one has no number" hole in the middle of the step type, which
every caller then has to handle.

### Position is a numeric literal union, not `number`

The position helper returns `1 | 2 | 3 | 4 | 5 | 6`. The spec says one to six,
so the type can say it too, and a caller that switches on the number gets
exhaustiveness checking.

### The event union discriminates on a `type` field of kebab-case literals

One `type` field per event, with values matching the spec's names
(`round-requested`, `service-chosen`, and so on). Kebab-case for consistency
with the step literals, and the values read the same in a log as in code.

Agent-bearing and round-only events are deliberately **not** split into two
exported base types. A shared `{ round }` base plus an agent mixin would make
`agentId` optional-ish at the base and invite reading it where it does not
exist; each event instead declares exactly the fields it has.

## Risks / Trade-offs

- **The serializability constraint is structural, so a future event added as an
  `interface` would fail the assertion confusingly** → The assertion lives next
  to the union with a comment naming the cause, and a task verifies the
  positive case compiles. A reviewer sees a failing compile with a pointer,
  not a silent gap.
- **No event factories means each producer builds event objects by hand** →
  Accepted deliberately: the state machine is the first real producer and
  should define that API with knowledge of how it raises events. Factories now
  would be guesswork.
- **Events carry no timestamp, so these values alone cannot be ordered in
  time** → Intended. Ordering and timing belong to the log envelope, which is
  also the only component that may read a clock without breaking the purity of
  the game core.
- **Deriving `RoundStep` from a tuple means the type is one indirection from
  the literal list** → A reader sees `(typeof ROUND_STEPS)[number]` rather than
  six spelled-out literals. Worth it to make disagreement impossible, and the
  tuple itself reads as the list.

## Open Questions

- Whether the round number should become a branded type like `AgentId`. Safely
  deferrable: it changes no requirement and no task here, only the base type of
  one field, and the case for it only becomes real once round numbers and step
  positions flow through the same code.
