# Voxel Guard — handoff

## Where the project stands

The game core is complete as pure logic, and a runtime now drives it against
injected services. No UI, no Concordium code, no real service implementations.

**Ten capabilities, 88 requirements** in `openspec/specs/`:

| capability           | reqs | what it owns                                     |
| -------------------- | ---- | ------------------------------------------------ |
| `round-progression`  | 23   | what may happen when; the core rules             |
| `game-events`        | 11   | the fifteen events, recordable by construction   |
| `orders`             | 11   | a payment's promise, outliving its round         |
| `round-runtime`      | 11   | the player's actions, routing, guards, listeners |
| `agent-identity`     | 9    | who an agent is; the one reveal operation        |
| `agent-verification` | 6    | an outage is never a verdict                     |
| `fake-services`      | 5    | deterministic stand-ins, never in production     |
| `payment`            | 4    | only a verified-legit agent can be paid          |
| `delivery`           | 4    | opaque reference, view and download              |
| `round-steps`        | 4    | the six-step journey                             |

**Tests:** 186 (185 web, 1 server). `npm run check` runs typecheck, lint,
format check and tests across both workspaces, and the pre-commit hook runs it
on the `.nvmrc` Node regardless of the shell's.

**Last implementation commit:** `1e55c88` (round-runtime). Seven changes
archived under `openspec/changes/archive/`.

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

## Open obligations and deferred questions

**Obligations** — carried, not forgotten:

- `main.ts` is **not wired**. It cannot be until real port implementations exist
  outside `dev`. The wiring is proven at the type level only.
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

## The next change: a dev page for a full round

A development-only page that clicks through a whole round against the fake
services — the first time the game is playable by hand rather than by test.

It should: mount in `dev` behind `import.meta.env.DEV`, build the runtime with
`createFakeServices`, feed in a configurable cast (legit, villain, stranger,
outage), expose every player action, and show the round state, the order book
and what is in flight by subscribing to the runtime.

**It must not invent the real UI.** Per the standing rule above, this page is a
developer harness — plain controls and readouts, explicitly not the Agent Card,
the roadmap or any player-facing screen. Those are specified separately. If the
dev page starts to look like a design, stop and specify it instead.

It also makes `main.ts` wiring real for the first time, in the dev direction
only — which is worth noting as the first half of the obligation above.
