# Voxel Guard — handoff

## Where the project stands

The game core is complete as pure logic, a runtime drives it against injected
services, **a round can be played by hand in a browser** against the stand-ins,
and **verification is real end to end** — pressing Verify in the browser asks
the server, which asks the Concordium agent registry, and the agent's true role
comes back. Still no real UI, and no payment or delivery service.

**Fourteen capabilities, 144 requirements** in `openspec/specs/`:

| capability           | reqs | what it owns                                           |
| -------------------- | ---- | ------------------------------------------------------ |
| `round-progression`  | 23   | what may happen when; the core rules                   |
| `dev-round-page`     | 13   | the harness: a round played by hand, and only in dev   |
| `game-events`        | 11   | the fifteen events, recordable by construction         |
| `orders`             | 11   | a payment's promise, outliving its round               |
| `round-runtime`      | 11   | the player's actions, routing, guards, listeners       |
| `server-runtime`     | 14   | where the server listens, configured, and /verify      |
| `agent-identity`     | 9    | who an agent is; the one reveal operation              |
| `agent-badge-check`  | 10   | what the registry is asked, and what each answer means |
| `agent-verification` | 8    | an outage is never a verdict; a verdict says why       |
| `fake-services`      | 5    | deterministic stand-ins, never in production           |
| `payment`            | 4    | only a verified-legit agent can be paid                |
| `delivery`           | 4    | opaque reference, view and download                    |
| `round-steps`        | 4    | the six-step journey                                   |
| `shared-types`       | 5    | the vocabulary the browser and the server share        |

**Tests:** 400 (287 web, 113 server), plus 6 live checks run by hand. `npm run check` runs typecheck, lint,
format check and tests across both workspaces, and the pre-commit hook runs it
on the `.nvmrc` Node regardless of the shell's. **Use that Node for npm
commands** — a shell on an older one trips the engine constraint.

**Last implementation commit:** `41f44fb` (verification-findings). Thirteen
changes archived under `openspec/changes/archive/`.

**Three workspaces now**: `packages/*`, `web`, `server`.
`@voxel-guard/shared-types` holds what the browser and the server must agree
on — **and ships no JavaScript at all**: `exports` points only at `types`, so a
value written there is unreachable at runtime and "types only, no logic" needs
nobody to remember it. `VerificationResult` and `AgentTokenId` live there;
`web/src/game` re-exports both, so nothing else had to change.

**Two dependencies, one per workspace:** `happy-dom` in `web`, for the single
test that mounts the harness; `@concordium/web-sdk@12.1.0` in `server`. The
shared types add none.

## Concordium, proven on this Node

`@concordium/web-sdk@12.1.0` works on Node 26.13.1 — with `@grpc/grpc-js@1.14.7`
and the `@concordium/rust-bindings@4.1.0` WASM bindings, all reached by a live
read-only call to `grpc.testnet.concordium.com:20000`. `protobufjs`'s postinstall
script is **deliberately unapproved**; nothing needed it.

**x402 does not force a web framework.** `@x402/core@2.32.0` exposes the
merchant side directly — `x402ResourceServer` and `x402HTTPResourceServer`, plus
a `./facilitator` entry — and `@x402/express` / `@x402/hono` are thin adapters
over it. So `node:http` is not a corner. Two things for the payment change:
**`@x402/concordium@2.32.0` exists** (`ExactConcordiumScheme`,
`toConcordiumFacilitatorSigner`, testnet constants) and depends on the same
web-sdk; but **its default assets are CCD and USDR, not EUDemo**, which looks
like a custom asset to register. Use the scoped `@x402/*@2.32.x` family — the
unscoped `x402-*@1.2.0` packages are the previous generation and have no
Concordium implementation.

## Verifying an agent for real

```
curl -X POST http://127.0.0.1:8787/verify \
  -H 'content-type: application/json' \
  -d '{"claimedToken":"JyP9USAPxy4jtXQMrtKT9"}'
```

The registry is an MCP server at `https://agent-registry-mcp.concordium.com/mcp`
and the tool is `check_badge`, which takes a **CIS-8004 token address** — not a
numeric token id. The game's two agents, resolved once with `agent_of` and
recorded as fixtures:

| token id | token address           | verdict         | why                     |
| -------- | ----------------------- | --------------- | ----------------------- |
| 1309     | `JyP9USAPxy4jtXQMrtKT9` | passed, legit   | all 14 checks hold      |
| 1484     | `JyP9XjhfyVMA6MyyU4S8Y` | failed, villain | `hash_matches_on_chain` |

1484's card was edited after it was pinned, so it still fetches but no longer
hashes to the on-chain `metadata_hash` — permanently broken, which is exactly
the villain the game needs.

**The mapping's order is the rule**, not an implementation detail: not-found
before card-fetched, card-fetched before `badge_valid`, villain last. So an
unregistered agent is a stranger rather than a villain, and an unreachable card
is an **outage** rather than a verdict — because from outside, a removed card
and a downed host look identical.

`npm run test:network --workspace @voxel-guard/server` runs the live checks
(chain and registry, 6 cases). Excluded from `npm run check`.

**Known and not worth fixing:** the card is served through a cache, so a card
edited moments ago can still hash-match briefly. 1484 is permanently broken, so
the cast is unaffected.

## Trying real verification in the browser

Both halves, their settings agreeing, in two terminals:

```
cp .env.example .env
npm run dev:server     # 127.0.0.1:8787
npm run dev:web        # 127.0.0.1:5173 — pinned; a clash fails at startup
```

Then <http://localhost:5173/?dev-round>, tick **verify against the real
server**, and play: request → choose → arrives → pick → verify.

**Against the real server the claimed token decides the verdict**, not the
cast's role — the answer comes from the chain. Each cast member claims its own:

| cast member      | claims                         | verdict          |
| ---------------- | ------------------------------ | ---------------- |
| `agent-legit`    | `JyP9USAPxy4jtXQMrtKT9`        | passed, legit    |
| `agent-villain`  | `JyP9XjhfyVMA6MyyU4S8Y`        | failed, villain  |
| `agent-stranger` | nothing                        | failed, stranger |
| `agent-outage`   | a deliberately invalid address | unavailable      |

`agent-outage` is the awkward one and the reasoning is worth keeping: an outage
is a property of the service, not of an agent, so no token stages one; and it
cannot claim _nothing_, because the stand-ins treat an absent token as deciding
the matter. **To see a genuine outage, stop the server.**

The agents readout says **why**, not just what: a failed verdict names the
checks that did not hold (`failed: hash_matches_on_chain`), an outage gives its
reason, and a passing one says so without listing every check it passed.

Payment and delivery are still stood in, so the round still reaches a collected
delivery. `web/src/dev/README.md` has the detail.

## Running the server

```
cp .env.example .env     # placeholders are enough for testnet
npm run dev:server
curl http://127.0.0.1:8787/health   # {"up":true,"network":"testnet"}
curl http://127.0.0.1:8787/status   # + the chain's version and block height
```

It listens on **`127.0.0.1` only** — a constant, not a setting, because it will
hold the facilitator key. A missing or malformed setting stops it before it
listens and names the settings, never their values; the only setting values it
ever prints are the port and the network. `npm run test:network --workspace
@voxel-guard/server` is the one check that calls the real testnet, and it is
excluded from `npm run check` so a commit never needs the internet.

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
- **The server cannot leak a setting, because there is nowhere to put one.** A
  configuration problem is `{ name, expected }` — no field a value could go in —
  so a leak would have to be a new type rather than a careless line. The same
  habit as the game core's branded ids, applied to secrets. The one permitted
  exception is a closed list: the startup line may name the port and the
  network, and `startup.ts` exists so that list is tested rather than
  remembered.
- **Loopback is a constant, not a setting.** `127.0.0.1` is written in the code
  with no environment variable that could widen it, because the server will hold
  the facilitator key. Proven by the socket (`lsof`), not by reading the source.
- **An unreachable dependency is a value, both layers down.** The chain client
  never throws: `check()` answers reachable-with-details or
  unreachable-with-reason, which is what lets the status endpoint be tested
  without a network and keeps an outage off the server's critical path — the
  same shape as the game core's ports.
- **A workspace package is not an external import, to lint.** npm links it to a
  path inside the project, so `boundaries` sees it as neither element nor
  external and a `module.source` deny/allow — written exactly like the `three`
  rule — is **silently ignored**. Found by probing it, not by reading. Name the
  package as a `boundaries` element instead and add it to the allow list of the
  layers that may hold it: `default: 'disallow'` then does the denying, so a
  layer added later is refused without anyone remembering to deny it.
- **A package can make "no runtime code" structural.** `shared-types` has no
  `main` and no build — `exports` names only `types` — so a value written there
  is unreachable (`ERR_PACKAGE_PATH_NOT_EXPORTED`) from both workspaces.
- **Runtime state is the third category, and it has a shape.** Neither the
  round nor the orders, but useful to a screen: what is in flight, and what each
  verification found. Both are written through the same `waiting` helper so the
  notice follows the write, read by no decider, and never recorded as an event.
  A verification's findings are kept **only when the rules accepted the result**
  — so a late answer for an agent sent away mid-check stores nothing, and the
  findings can never claim what the round denies.
- **A stand-in and the real thing can disagree about what decides an answer,
  and only a browser finds it.** The harness's villain verified as _legit_
  against the real server: every cast member had been given the legit agent's
  token address, which no stand-in could reveal — the stand-in answers from its
  configured role, the real server from the claimed token. Found by hand, in a
  browser, which is exactly what that step is for.
- **A hand-rolled protocol client is acceptable only if every surprise is an
  outage.** The registry is reached with `fetch` rather than the MCP SDK, which
  would have added 95 packages — express, hono, cors, jose, ajv — for a client,
  to the machine that will hold the facilitator key. The protocol is
  implemented rather than assumed (handshake, session id, negotiated version,
  JSON or event-stream framing), and nine failure modes each answer
  `unavailable` with a reason. It sits behind `BadgeCheck`, so the SDK is a
  one-file swap if the registry ever outgrows this.
- **Test code stays out of what ships, on the server too.**
  `tsconfig.build.json` excludes `*.test.ts` from the build and the build
  deletes `dist` first; `tsconfig.json` still includes the tests, so they are
  typechecked and linted exactly as before.

## Open obligations and deferred questions

**Obligations** — carried, not forgotten:

- `main.ts` is **half wired**. The entry file now builds a real runtime — but
  only in the dev direction, from stand-ins, inside the harness. Wiring it for
  players still waits on real port implementations outside `dev`.
- **Orders do not survive a page reload.** Nothing persists the order book.
- A round's `receive` step has no meaning yet beyond waiting for an order.
- **Payment and delivery results are not shared yet.** `shared-types` holds the
  verification result and the agent token; the payment and delivery result types
  move there when something outside `web` needs them — the payment change. Note
  the lint consequence, since the first attempt got it wrong: a workspace
  package is _not_ external to `boundaries`, so a `module.source` carve-out does
  nothing. Add the type to the package and it is already covered by the
  `shared-types` element.
- **Where the server is hosted is still open**, which is safe only because it
  binds to loopback. Deciding it means revisiting that constant on purpose.

**Deferred, each needing no change to existing specs:** **whether the
hash-chained log records a verification's individual checks — the log change's
decision, deliberately not made by the change that put them on screen**;
replaying missed events to a late subscriber (for now, subscribe before the
first round); an order's delivery-attempt history; branding the round number; a machine-readable code
beside `unavailable`'s reason; recording _why_ a round ended; and whether
`payment-started` / `delivery-started` events should exist (decided against —
no rule needs them).

**Still undecided by design, never to be guessed in code or specs:** the agents'
starting look; whether a paid agent leaves by itself (no — it stays until
dismissed); how many agents arrive and in what order; what a delivery contains;
and whether the UI confirms before dismissing a paid agent.

**Closed by `verification-server`:** token 1309's on-chain encoding. It is
neither decimal nor hex CIS-2 — the badge check takes the **CIS-8004 token
address** (`JyP9USAPxy4jtXQMrtKT9`), and the numeric id is only an input to the
registry's `agent_of` tool, used once to produce fixtures.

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

The harness and the server foundation are both archived. **What follows is a
decision, not a deduction** — the candidates, with what each would cost:

- **The first UI spec.** One screen at a time — the roadmap bar, the Agent Card,
  the service window or the order tracker — specified together before any of it
  is built. Verification is now real, so the Agent Card has something true to
  show.
- **Payment, after that.** The facilitator key, x402 and the EUDemo asset
  question. The largest piece, and the only one that needs a secret.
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

Two habits worth keeping, because both earned their place: **writing each rule
as a given/when/then scenario and turning it straight into a test** has now
caught a spec that was wrong about the game's own rules and a defect in the
runtime, neither of which prose would have found. And **proving a dependency
before planning around it** is why nothing here rests on whether the Concordium
packages run on this Node.
