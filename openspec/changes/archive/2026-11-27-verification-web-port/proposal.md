# Proposal

## Why

The server verifies agents for real and nothing asks it. The browser's only
verification is the stand-in in `dev`, answering from a lookup table.

This is **slice 3 of three**, and the one that closes the loop: the game's
`VerificationPort` implemented against `POST /verify`, so pressing Verify in the
browser asks the Concordium agent registry and gets back what the agent really
is. Slice 1 put the vocabulary where both sides reach it; slice 2 made the
answer real; this connects them.

It also makes the harness genuinely useful: one switch and the same round runs
against the real chain, with payment and delivery still stood in.

## What Changes

- **A real `VerificationPort` in `services`**, calling `POST /verify` with the
  agent's claimed token **and nothing else** — the endpoint rejects anything
  more, so sending more would be a bug the server would catch.
- **Every way of not getting an answer becomes `unavailable`**: the server
  down, a timeout, a non-OK reply, or a reply that does not look like a
  verification result. **Never `failed`, never a crash.** The game's oldest rule
  — an outage is not a verdict — now spans the network.
- **The reply is validated before it is trusted.** A body is only a verification
  result if it says it is: the outcome is one of the three, a verdict carries a
  role consistent with it, and an `unavailable` carries no role. Anything else
  is treated as the server not having answered.
- **A `400` is reported as `unavailable` and logged loudly.** A rejection means
  *our own code* sent a bad request — the server rejects unknown fields and
  malformed claims by design. The game sees an outage, because that is all it
  can do with it; but it is not swallowed, because a silent 400 would look like
  flaky verification forever.
- **The server's address comes from a Vite setting**, `VITE_SERVER_URL`,
  defaulting to `http://127.0.0.1:8787` — the address the server actually binds
  to.
- **The harness can switch verification between the stand-in and the real
  server**, keeping payment and delivery stood in, so a whole round can be
  played against the real registry without a payment service existing.

Out of scope: payment, delivery, the hash-chained log, wiring `main.ts` for
players, and any player-facing UI.

## Capabilities

### New Capabilities

None. The browser's end of verification is `agent-verification`'s business, and
the harness's is `dev-round-page`'s.

### Modified Capabilities

- `agent-verification`: gains the rule that **the answer crossing a network
  changes nothing** — a result that cannot be obtained or cannot be trusted is
  `unavailable`, and a reply that merely claims to be a verdict is not one. The
  existing requirements are untouched; this says what the port must do at the
  boundary, which no requirement covers today because nothing crossed one.
- `dev-round-page`: gains the switch between the stand-in and the real server,
  and the rule that a request **our own code got wrong** is visible in the
  activity log rather than hidden inside an outage.

## Impact

- **Code**: a new module in `web/src/services` (the port and the reply
  validation) plus its tests; the harness's session gains the switch and its
  cast gains the choice; `.env.example` and the README gain `VITE_SERVER_URL`.
  **No `server/` changes** — slice 2 built the endpoint and nothing about it
  moves.
- **Dependencies**: none. `fetch` is in the browser.
- **The game core does not change.** `VerificationPort` already says "verify
  this agent, receive a result in due course"; this is the first real
  implementation of it, which is what the interface was for.
- **Layer rules hold unchanged**: `ui` and `scene` still import nothing from
  `services`, and the harness page still cannot name `services` — see below.

### Where the switch lives, and why it is not in the page

The dev page is forbidden by lint from importing `services` or the stand-ins:
`dev-round-page` put a `no-restricted-imports` rule on that one file so the page
can only speak `RoundRuntime`. The real port lives in `services`.

So **the switch belongs to the session module**, which is already the one place
allowed to build a runtime from concrete parts. The page gets one more cast
choice — "verify against: stand-in / the real server" — and the session mixes a
real verification port with stand-in payment and delivery. The seam that made
the harness honest about wiring is the same seam that makes this possible, which
is a good sign it was drawn in the right place.

### Recorded assumptions

- **The port sends the claimed token and nothing else**, exactly as the
  endpoint demands. The agent's display name, its claimed service and its id
  stay in the browser: the server has no business knowing them to check a badge.
- **A reply that does not match the result shape is an outage, not a parse
  error.** The server is trusted to be our server, but not trusted to be the
  version we expect — a deployment skew should look like an outage the player
  can retry, not a crash.
- **The 400 log is a developer's channel, not the player's.** It goes to the
  console and, in the harness, to the activity list. Nothing player-facing is
  decided here.
- **No retries.** One request, one answer; an outage is retryable by pressing
  Verify again, which the game already allows. The same decision slice 2 made
  for the registry.
- **A timeout of the port's own**, because `fetch` has none by default and a
  browser tab waiting forever is worse than an outage.
- **`VITE_SERVER_URL` defaults to `http://127.0.0.1:8787`** rather than
  `localhost`, matching what the server binds to. Worth stating because they are
  not always the same address.

### CORS could have bitten silently, so it is made loud instead

The server allows exactly one origin, `WEB_ORIGIN`, and Vite's default is to
take the **next free port** if 5173 is busy — which has already happened in this
project. The browser would then refuse the reply and the game would see
`unavailable`, with the real cause being a port number nobody looked at.

**So the dev server is pinned.** `server.port = 5173` with
`server.strictPort = true`, which makes Vite **fail at startup** if the port is
taken rather than drifting to another one. A loud failure naming the port is a
far better teacher than verification that mysteriously never works, and
`WEB_ORIGIN` keeps defaulting to that same origin so the two agree out of the
box.

What is left is honest: if somebody deliberately changes one, they must change
the other. That is what one allowed origin means, and it is the right trade on a
server that will hold the facilitator key.

### Open decisions, left open

- **Whether results are cached**, server-side or browser-side. Unchanged from
  slice 2: every Verify asks.
- **What the player is shown for an outage versus a verdict.** That is the Agent
  Card's business, and the UI is still unspecified.
