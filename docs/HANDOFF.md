# Voxel Guard — handoff

## Where the project stands

The game core is complete as pure logic, a runtime drives it against injected
services, and **a round can now be played by hand in a browser** — against the
stand-ins, through a developer harness. Still no real UI, no Concordium code and
no real service implementations.

**Eleven capabilities, 101 requirements** in `openspec/specs/`:

| capability           | reqs | what it owns                                         |
| -------------------- | ---- | ---------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                 |
| `dev-round-page`     | 13   | the harness: a round played by hand, and only in dev |
| `game-events`        | 11   | the fifteen events, recordable by construction       |
| `orders`             | 11   | a payment's promise, outliving its round             |
| `round-runtime`      | 11   | the player's actions, routing, guards, listeners     |
| `agent-identity`     | 9    | who an agent is; the one reveal operation            |
| `agent-verification` | 6    | an outage is never a verdict                         |
| `fake-services`      | 5    | deterministic stand-ins, never in production         |
| `payment`            | 4    | only a verified-legit agent can be paid              |
| `delivery`           | 4    | opaque reference, view and download                  |
| `round-steps`        | 4    | the six-step journey                                 |

**Tests:** 222 (221 web, 1 server). `npm run check` runs typecheck, lint,
format check and tests across both workspaces, and the pre-commit hook runs it
on the `.nvmrc` Node regardless of the shell's. **Use that Node for npm
commands** — a shell on an older one trips the engine constraint.

**Last implementation commit:** `91f9ea6` (dev-round-page). Eight changes
archived under `openspec/changes/archive/`.

**One dependency, added by that change:** `happy-dom` in `web`, for the single
test that mounts the harness. Asked for by a docblock on that file, so the other
tests still run in Node with no DOM.

## Playing a round by hand

```
npm run dev:web
# then the printed address, with the marker appended:
http://localhost:5173/?dev-round
```

Plain buttons and a text dump: a cast to choose, a control per runtime action,
readouts of the step, agents, orders and what is in flight, and a log of
everything accepted, rejected or refused with its reason. `web/src/dev/README.md`
has the detail. It is **not** the game interface and must never grow into one.

## Key design decisions, and why

- **Layers are enforced, not documented.** `game → shared` only;
  `services → game`; `scene`/`ui` never import `services`; nothing imports
  `dev`. The runtime is therefore split: its **interface lives in `game`** so
  the UI can depend on it, its **implementation in `services`**, and `main.ts`
  wires them. The **fakes live in `dev`**, where the production build is proven
  to exclude them — and because lint governs test files too, the runtime's
  end-to-end tests live in `dev` alongside them.
- **Anything that matters is a compile error.** Branded ids that cannot be
  swapped; `LegitAgent` so an unverified agent cannot reach the payment port;
  `unavailable` excluded from the reveal helper so an outage can never brand a
  legit agent; events declared as `type` aliases because an `interface` silently
  fails the recordability constraint; mapped types and `never` guards so no
  event kind can exist without a step, a rule and a route.
- **Two pure deciders, one partitioned event union.** `applyEvent` for the
  round, `applyOrderEvent` for the order book, with the payment kinds in both
  and a compile-time assertion that the halves cover every kind. Each decides
  independently — which is what lets a payment landing after the round ended
  still create its order.
- **Orders are independent of rounds.** This reversed an earlier decision
  (progress lives only in agent statuses): dismissal overwrites the status, so
  the round records its _order reference_ instead. Stated in the proposal rather
  than quietly changed.
- **The runtime decides no rule.** Every state change goes through a decider.
  Runtime refusals (guards before a service is called) are a separate vocabulary
  from game rejections, and the one-payment rule is enforced twice — the guard
  against a racing call, the rules against a second accepted payment.
- **Every guard was probed in the failing direction.** A guard that cannot fail
  proves nothing, so each was broken deliberately, the compiler error recorded,
  and the break reverted.
- **The harness rehearses the real UI's wiring, and lint holds it to that.** One
  session module builds the runtime from the stand-ins; the page itself sees only
  `RoundRuntime`, enforced by a `no-restricted-imports` rule scoped to that one
  file — the layer boundaries cannot help, since page and stand-ins are both
  `dev`. Nothing in the harness is ever disabled, so a refusal can be seen rather
  than prevented.
- **A sentinel only proves something if it is referenced.** The harness's
  sentinel is logged by the mount, not merely exported: an unreferenced export
  would be tree-shaken on its own, so its absence from `dist` would prove
  nothing.
- **Scenarios written as given/when/then catch their own mistakes.** Turning
  each into a test exposed a spec scenario that was wrong about the rules
  (ending a round with an agent present is accepted — `endRound` dismisses
  everyone first) and a real defect in the runtime: it announced a wait _after_
  telling watchers, so a payment in progress read as not running. Both were
  corrected rather than worked around; see the archived change.

## Open obligations and deferred questions

**Obligations** — carried, not forgotten:

- `main.ts` is **half wired**. The entry file now builds a real runtime — but
  only in the dev direction, from stand-ins, inside the harness. Wiring it for
  players still waits on real port implementations outside `dev`.
- **Orders do not survive a page reload.** Nothing persists the order book.
- A round's `receive` step has no meaning yet beyond waiting for an order.

**Deferred, each needing no change to existing specs:** replaying missed events
to a late subscriber (for now, subscribe before the first round); an order's
delivery-attempt history; branding the round number; a machine-readable code
beside `unavailable`'s reason; recording _why_ a round ended; and whether
`payment-started` / `delivery-started` events should exist (decided against —
no rule needs them).

**Still undecided by design, never to be guessed in code or specs:** the agents'
starting look; whether a paid agent leaves by itself (no — it stays until
dismissed); how many agents arrive and in what order; what a delivery contains;
whether the UI confirms before dismissing a paid agent; and token 1309's
on-chain encoding (decimal or hex CIS-2).

## Standing rules

- **Before any probe that reverts files, commit or stash first.** Never
  `git checkout` over uncommitted work — it has already destroyed work once.
- Small changes, roughly 30 minutes each. Each ends with `npm run check`, then
  commit, push, archive.
- Never print, log or commit secrets. The server holds the facilitator key; the
  browser never holds keys.
- **Never invent UI layout or visuals.** They get specified together, one change
  at a time.
- Open decisions are never guessed in code or specs.

## The next change: not yet chosen

The dev harness is done and archived, and with it the last thing that could be
built without deciding something. **What follows is a decision, not a deduction**
— the candidates, with what each would cost:

- **The real services.** Implements the three ports outside `dev` against the
  server and Concordium, and finishes the `main.ts` wiring for players. The
  largest piece, and the only one that needs the facilitator key, token 1309's
  encoding and the server's verification endpoint. Everything else can wait
  behind it.
- **The first UI spec.** One screen at a time — the roadmap bar, the Agent Card,
  the service window or the order tracker — specified together before any of it
  is built, because none of it may be invented. The harness proves the
  interface the UI will consume already works.
- **The hash-chained log.** It subscribes as a listener and needs no new
  vocabulary; the runtime already announces every accepted event, every refusal
  and every change of state, including waits.
- **Persistence.** Orders do not survive a reload. Smallest of the four, and the
  one the harness makes most obvious: reset and reload are currently the same
  thing.

Whichever it is, the harness is now the cheapest way to watch the consequence of
a change to the core, and the standing rules still hold — small changes, each
ending in `npm run check`, commit, push, archive.
