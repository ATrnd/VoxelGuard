# Design

## Context

See proposal.md — Why, its section on where the runtime lives, and its two notes
on what the request assumes the code does not yet provide. The relevant existing
state:

- `applyEvent(RoundState, RoundEvent)` and
  `applyOrderEvent(OrderBook, OrderEvent)` are the only deciders. `RoundEvent`
  and `OrderEvent` partition `GameEvent`, with the two payment kinds in both and
  a compile-time assertion that the halves cover every kind.
- The ports are `verify(agent: Agent)`, `pay(order, agent: LegitAgent, amount)`
  and `collect(order)`, each returning a promise of a result union.
- `revealRole` is the only producer of an established role; `isLegit` narrows an
  `Agent` to a `LegitAgent`.
- Layer allow-lists: `game → shared`; `services → game, shared`;
  `ui`/`scene → game, assets, shared`; nothing may import `dev` except the entry
  file. `boundaries/include` is `web/src/**/*.ts`, so **test files are governed
  by these rules too**.

## Goals / Non-Goals

**Goals:**

- Keep the runtime free of game rules, so the specs stay the single authority
  and the runtime is replaceable.
- Make the routing obligation provable rather than reviewed.

**Non-Goals:**

- Persisting anything. Orders surviving a reload is explicitly out of scope and
  noted for later; nothing here writes to storage.
- Deciding arrivals, delivery contents, or any UI behaviour.

## Decisions

### Interface in `game`, implementation in `services`, wiring in `main.ts`

The runtime is split in two because the layers require it, and the split is the
only way the UI can reach a runtime that lives in `services`:

```
game/round-runtime.ts      the RoundRuntime interface — actions + subscribe
services/round-runtime.ts  createRoundRuntime(ports, newOrderRef) — impure
main.ts                    builds the implementation, hands it to ui/scene
                           as the game-layer interface
```

`ui` and `scene` import only the interface, from `game`, which they are already
permitted to import. They never name `services`.

Alternative considered: putting the implementation in `game` so the UI could
import it directly. Allowed by lint — it needs nothing but `game` and `shared` —
but rejected: `game` is the deterministic layer, and a stateful asynchronous
orchestrator in it would make "pure logic only" untrue for the layer the whole
project leans on.

### Fakes in `dev`, and the tests that use them in `dev` too

Enforced exclusion from production was the requirement, and `dev` is the layer
already proven absent from the production bundle. Because the boundaries rules
cover test files and no layer may import `dev`, a test in `services/` cannot
import a fake. So:

```
dev/fake-services.ts        the three stand-ins
dev/round-runtime.test.ts   the end-to-end tests that drive the runtime
```

`dev` may import `services`, so those tests reach the runtime. The cost is that
the runtime's end-to-end tests do not sit beside the runtime. Accepted: a test
in the wrong folder is a navigation annoyance, while a fake importable from
production code is a correctness hazard.

Alternative considered: exempting `*.test.ts` from the boundaries rules so tests
could import `dev` from anywhere. Rejected — it would weaken the guard for every
layer to buy file placement.

### The runtime holds the agents; the round state cannot

`RoundState` records `{ agentId, status }`. The ports need the agent itself. So
the runtime keeps the arrivals it was handed, keyed by id, and that roster is the
chain from a verification to a payment:

```
verify(agent)  →  result
                  revealRole(agent, result)  →  agent with its role established
                  isLegit(agent)             →  LegitAgent, which pay accepts
```

Without the roster there is nothing to pass to `pay`, because a `LegitAgent`
cannot be produced from an id and a status. This is precisely the single-producer
design the service interfaces change built, used for the first time.

### Routing is a table over every event kind, and provable

Routing is a mapped type over `GameEventType`, so a new kind cannot be added
without deciding where it goes:

```
const ROUTE: { readonly [K in GameEventType]: { round: boolean; book: boolean } }
```

To make the obligation testable rather than reviewed, `event.ts` gains two
runtime lists — `ROUND_EVENT_TYPES` and `ORDER_EVENT_TYPES` — each tied to its
union by the same `IsSame` assertion already used for `GAME_EVENT_TYPES`. The
test then asserts, for all fifteen kinds, that `ROUTE` agrees with those lists.
A kind added to a union without updating the table fails to compile; a table
that disagrees with the unions fails the test.

### Each decision is independent, and both answers are reported

An event is put to each machine that claims it, and the results are combined
rather than short-circuited: the round may refuse while the book accepts. That is
what makes "a payment landing after the round ended still creates its order"
work, and it is why the runtime commits each machine's new state separately
instead of treating one refusal as failure.

### Runtime refusals are a separate vocabulary from game rejections

Guards that run before a port is called have their own reasons — nothing is in
flight that the rules could judge, because no event exists yet. Keeping them in
a separate union makes it obvious in a log which refusals came from the rules and
which from the runtime, and keeps the rules' fixed set honest.

The one-payment rule ends up enforced twice: the guard refuses a *racing* call,
the rules refuse a *second accepted* payment. Neither alone is sufficient — the
guard cannot see history, and the rules cannot see a call that has not resolved.

### A thrown port is converted into its failure answer

The ports are specified to return failures as values, but a real implementation
can still throw — a network client, a JSON parse, a bug. Every port call is
wrapped, and a thrown error becomes the matching failure event
(`payment-failed`, `delivery-failed`, or an unavailable verification). Otherwise
the fire-and-forget delivery call would surface as an unhandled rejection with
nothing recorded.

### Ending a round is computed on a working copy

Dismiss-everyone-then-finish is a sequence of ordinary events applied to a local
copy of the state; the runtime commits only if every one is accepted, and
reports the first refusal otherwise. Partially ending a round would leave agents
dismissed with the round still open, which no rule describes.

### Listener isolation, and no started events for pay or deliver

Each listener is called inside its own `try`/`catch`; a throw is swallowed after
the remaining listeners are notified. Listeners are never the reason a round
breaks.

Only `verification-started` exists, because only the round rules need it. In-
flight calls live in runtime state — which agents, whether a payment, which
orders — exposed for a spinner and never recorded as events. Adding
payment-started and delivery-started would mean two more kinds and two more
`game-events` requirements for something no rule needs.

### Delays in the fakes are gates, not timers

An injected delay resolves when the test releases it, not after a duration. The
runtime reads no clock and neither do the fakes, so an async test is
deterministic and instant: ask, assert it is in progress, release, assert the
answer.

## Risks / Trade-offs

- **This is the project's first impure module** → The purity guarantees now end
  at the runtime's boundary rather than covering everything. Mitigated by the
  runtime deciding no rule: everything it does to state goes through a pure
  decider, and its own additions are guards and bookkeeping.
- **Fire-and-forget deliveries are not awaited by the caller** → A test must be
  able to observe them, which is exactly what the gated fakes are for. A
  delivery that nobody ever releases simply stays in flight, which is also the
  real behaviour.
- **The runtime's end-to-end tests live in `dev`** → Stated above with the
  reason. Anyone looking for them beside the runtime will not find them; the
  runtime module should say where they are.
- **Two more runtime lists in `event.ts`** → A third place listing event kinds,
  but each is tied to its union by an assertion, so they cannot drift silently.

## Open Questions

- Whether a new subscriber should be replayed the events it missed, or only see
  what happens next. Safely deferrable: it changes no requirement and no task
  here, and the answer depends on whether the hash-chained log or the UI
  subscribes first.
