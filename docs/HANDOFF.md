# Voxel Guard — handoff

## Where the project stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand with real money in the middle**: verification asks
the Concordium agent registry, and payment moves real testnet EUDemo over x402
to the agent's own on-chain wallet, confirmed by re-reading the chain. No
delivery, no log, no player-facing UI.

**15 capabilities, 173 requirements** in `openspec/specs/`:

| capability           | reqs | what it owns                                         |
| -------------------- | ---- | ---------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                 |
| `server-runtime`     | 21   | where the server listens, configured, and its routes |
| `dev-round-page`     | 16   | the harness: a round played by hand, and only in dev |
| `round-runtime`      | 16   | the player's actions, routing, guards, findings      |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means   |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why     |
| `x402-payment`       | 12   | how EUDemo is priced, paid, and confirmed on chain   |
| `game-events`        | 11   | the fifteen events, recordable by construction       |
| `orders`             | 11   | a payment's promise, outliving its round             |
| `agent-identity`     | 9    | who an agent is; the one reveal operation            |
| `fake-services`      | 5    | deterministic stand-ins, never in production         |
| `shared-types`       | 5    | the vocabulary the browser and the server share      |
| `payment`            | 4    | only a verified-legit agent can be paid              |
| `delivery`           | 4    | opaque reference, view and download                  |
| `round-steps`        | 4    | the six-step journey                                 |

**Tests:** 726 (356 web, 370 server), plus 11 read-only live checks run by hand
(`npm run test:network --workspace @voxel-guard/server`, excluded from
`npm run check` so a commit never needs the internet) and **2 that spend real
EUDemo**, gated again behind `VG_ALLOW_LIVE_PAYMENT=yes`.

**No active changes**; 15 archived under `openspec/changes/archive/`.

**How to run it** is in `README.md` (both halves together, real verification in
the browser, the cast's token addresses) and `web/src/dev/README.md` (the
harness). Not repeated here.

## Key design decisions, and why

- **Layers are enforced, not documented.** `eslint.config.mjs` is the
  authoritative source. Three worth knowing: a **workspace package is not
  external to `boundaries`** — npm links it inside the project, so a
  `module.source` carve-out is silently ignored and `shared-types` is named as
  an _element_ instead; the dev page has a `no-restricted-imports` rule so it
  speaks only `RoundRuntime`; `three` is confined to `scene` and `assets`.
- **Anything that matters is a compile or lint error.** Branded ids;
  `LegitAgent` so an unverified agent cannot reach the payment port;
  `unavailable` excluded from the reveal helper; a config `Problem` with no
  field a value could go in; `shared-types` shipping no JavaScript at all, so
  "types only, no logic" needs nobody to remember it.
- **Runtime state is the third category.** Neither the round nor the orders, but
  useful to a screen: what is in flight, and what each verification found. Both
  are written through one `waiting` helper so the notice follows the write — a
  watcher told "something changed" reads the new value, not the previous one —
  read by no decider, and never recorded as an event.
- **A payment that may have moved value is never reported as a failure.** A
  submitted-but-unconfirmed payment is `pending` at every layer, kept against
  its order as runtime state, and resolved by asking the chain again. A failure
  means no value moved: nothing submitted, or a chain-recorded rejection. The
  shape carries it — `pending` has a transaction and `failed` has none.
- **The compiler does not find your exhaustive matches for you.** Widening
  `PaymentResult` to three cases produced zero errors: a producer may return a
  subset of a union, and the one consumer was an `if`/`else` that compiled
  because both branches had a `reason`. "Anything that matters is a compile
  error" is something to arrange — a `switch` with a `never` default — and worth
  proving by trying to break it.
- **A finding is kept only when the rules accepted the result.** A late answer
  for an agent sent away mid-check stores nothing, so the findings can never
  claim what the round denies. Every finding belongs to a verification the round
  accepted.
- **The claimed token is the CIS-8004 token address**, not a numeric id:
  `check_badge` takes `JyP9USAPxy4jtXQMrtKT9` (1309, legit) or
  `JyP9XjhfyVMA6MyyU4S8Y` (1484, permanently broken). The numeric id is only an
  input to the registry's `agent_of`, used once to make fixtures. Against the
  real server the **claimed token decides the verdict**, not the cast's role.
- **An outage is never a verdict, at every layer.** The chain client, the badge
  check and the browser port each answer with a value rather than throwing; an
  unreachable card is `unavailable`, never villain. A hand-rolled MCP client is
  acceptable _only_ because every protocol surprise maps to an outage.
- **A stand-in and the real thing can disagree about what decides an answer, and
  only a browser finds it.** The harness's villain verified as _legit_ because
  every cast member had the legit agent's token — invisible to a stand-in, which
  answers from its role. Hence the by-hand browser step on each change.
- **Make the likely failure loud.** The dev server is pinned with `strictPort`,
  so a port clash fails at startup instead of silently breaking CORS; a sentinel
  is logged rather than merely exported, or tree-shaking would make its absence
  prove nothing.
- **Every guard is probed in the failing direction**, and specs are written as
  given/when/then so they become tests — which has now caught a wrong spec, a
  defect in the runtime, and a lint rule that enforced nothing.

## Open obligations and deferred questions

**Obligations:**

- `main.ts` is **half wired** — it builds a real runtime only in the dev
  direction. Wiring it for players waits on real payment and delivery.
- **Orders do not survive a page reload.** Nothing persists the order book.
- **Delivery's result type is not shared yet.** It moves into `shared-types`
  when something outside `web` needs it, as payment's did.
- **The EUDemo price is written in two places** — `server/src/price.ts` and the
  harness's `payAmountFor` — because the browser cannot import the server and
  `shared-types` ships no JavaScript. Safe only because `/pay` refuses a
  mismatch loudly instead of preferring a side.
- A round's `receive` step has no meaning yet beyond waiting for an order.
- **Where the server is hosted is open**, which is safe only because it binds to
  loopback.
- **A payment that genuinely timed out has never been resolved against the real
  chain.** The path is built and exercised either side of the timeout, but a
  testnet cannot be made to time out on request, so the timeout itself is still
  stood in. Worth revisiting if a real one ever occurs — the ledger will hold it
  as `pending-unknown`, and `/payment-status` is how to finish it.

**Deferred, needing no spec change:** **whether the hash-chained log records a
verification's individual checks — the log change's decision, deliberately not
settled by the change that put them on screen**; replaying missed events to a
late subscriber; an order's delivery-attempt history; branding the round number;
a machine-readable code beside `unavailable`'s reason; recording _why_ a round
ended; and whether `payment-started` / `delivery-started` events should exist
(decided against — no rule needs them).

**Never to be guessed in code or specs:** the agents' starting look; whether a
paid agent leaves by itself (no — it stays until dismissed); how many agents
arrive and in what order; what a delivery contains; whether the UI confirms
before dismissing a paid agent.

**Known and not worth fixing:** the agent's card is served through a cache, so a
card edited moments ago can still hash-match briefly. 1484 is permanently
broken, so the cast is unaffected.

## Standing rules

- **Use the Node in `.nvmrc`** (26.13.1) for every command. An older one trips
  the engine constraint; the pre-commit hook switches to it regardless.
- **Before any probe that reverts files, commit or stash first.** Never
  `git checkout` over uncommitted work — it has destroyed work once.
- **Never print, log or commit secrets.** The server holds keys; the browser
  never does. A config refusal names settings, never values.
- **Keys are pasted by the user only.** Never generate, invent or commit one,
  and never ask for one in a file that is tracked.
- **Never invent UI layout or visuals.** They get specified together, one change
  at a time. Open decisions are never guessed.
- Small changes, roughly 30 minutes each, each ending in `npm run check`, then
  commit, push, archive.

## The next changes, in order

1. **Agent 1309 as a separate Concordium-native service**, delivering a real
   on-chain report — the first delivery that is not a stand-in, and the first
   time the agent the game verifies is a thing that actually does something.
2. **The hash-chained log, and its anchor.** It subscribes as a listener and
   needs no new vocabulary: the runtime already announces every accepted event,
   rejection, refusal and state change. This is where the deferred
   checks-in-the-log question gets decided.
3. **Age verification** as a real unlock gating other, locked features.
