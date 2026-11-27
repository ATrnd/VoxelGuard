# Proposal

## Why

`agent-verification` has said since the beginning that a verification result
comes from the server and that an outage is never a verdict. Nothing has ever
verified anything: the only implementation is a stand-in in `dev` that answers
from a lookup table.

This is **slice 2 of three**. Slice 1 put the vocabulary where both sides can
reach it; this one makes the answer real — the server asks the Concordium agent
registry whether an agent's badge is valid, and turns what it finds into the
result the game already understands. Slice 3 connects the browser to it.

Read-only throughout: no keys, no transactions, nothing signed.

## What the badge check actually is, proven live

Established by live read-only calls before planning, so nothing here is
inferred. The registry is an MCP server at
`https://agent-registry-mcp.concordium.com/mcp`, and the tool is `check_badge`,
taking `{ id, network }` where `id` is a **CIS-8004 badge token address** in
short base58 form.

The two fixtures, resolved once with the `agent_of` tool and recorded rather
than looked up at request time:

| token id | token address           | `badge_valid` | failing checks           |
| -------- | ----------------------- | ------------- | ------------------------ |
| 1309     | `JyP9USAPxy4jtXQMrtKT9` | `true`        | none                     |
| 1484     | `JyP9XjhfyVMA6MyyU4S8Y` | `false`       | `hash_matches_on_chain`  |

1484's card was edited after it was pinned, so it still fetches at HTTP 200 but
its SHA-256 no longer matches the on-chain `metadata_hash` — a permanently
broken badge, which is exactly the villain the game needs.

**No MCP SDK.** The whole flow reproduces with `fetch` — `initialize`, then
`tools/call` — against the real endpoint, with no session id and no SSE framing.
The official SDK would add 95 packages including express, hono, cors, jose and
ajv, for a client, to the machine that will later hold the facilitator key.

## What Changes

- **One endpoint, `POST /verify`**, taking the agent's claimed token and nothing
  else, and answering with a verification result.
- **Input is validated before anything is called.** A malformed claim never
  reaches the registry.
- **The body accepts exactly one field.** Any other — a role, an outcome, a set
  of checks — is rejected. **A player can never send in a verdict**, which is
  the core rule that verification results come from the server.
- **The badge check sits behind a one-method interface**, so the standard tests
  drive stand-ins for valid, invalid, not-found and outage, and nothing in
  `npm run check` touches the network.
- **The four outcomes**, mapped from what the registry reports:
  - `badge_valid` true → **passed, legit**
  - agent not found on chain → **failed, stranger** — the obligation
    `service-interfaces` recorded, now tested
  - card could not be fetched → **unavailable**, never villain
  - anything else wrong → **failed, villain**
  - a timeout, a network error, or a reply that is not JSON → **unavailable**
- **The result carries the individual checks** as plain data — each name and
  whether it passed — plus the registry's issues, so the Agent Card can later
  show them and say why an agent failed. An `unavailable` result carries none.
- **A timeout of our own**, as `server-foundation` established: the registry
  being slow or down never stops the server answering anything else.
- **One real-network check**, excluded from `npm run check` exactly like the
  existing `test:network`, asserting 1309 passes as legit and 1484 fails as
  villain against live testnet.

Out of scope: payment, delivery, the hash-chained log, wiring `main.ts` for
players, any UI, and the web-side port — that is slice 3.

## Capabilities

### New Capabilities

- `agent-badge-check`: how the server establishes an agent's role from the
  Concordium agent registry — what it is asked, what each answer means, and the
  rule that anything other than a clear verdict is an outage rather than a
  judgement.

### Modified Capabilities

- `agent-verification`: a verification result gains **the individual checks it
  was based on**. Today a result is an outcome and a role or a reason; a failed
  result cannot say which check failed, so no screen could ever show why. The
  requirement that results are plain recordable data is unchanged and now covers
  the checks too.
- `server-runtime`: the server gains its first endpoint that **does** something,
  so the requirement about what it offers has to say so. The existing rules —
  loopback only, one CORS origin, settings never printed, an unreachable
  dependency reported rather than fatal — all hold unchanged and now cover this
  endpoint too.

## Impact

- **Code**: new modules in `server/src` (the registry client, the badge check
  behind its interface, the mapping to a verification result, the endpoint and
  its input validation) plus their tests and one real-network check. The check
  type is added to `@voxel-guard/shared-types`, where slice 1 put the vocabulary.
  **No `web/src` changes** — the port is slice 3.
- **Dependencies**: **none added.** The registry is reached with `fetch`.
- **The dev fixtures change value.** The harness and several tests claim token
  `'1309'`; a claimed token is now a **token address**, so they become
  `'JyP9USAPxy4jtXQMrtKT9'`. The game core is unaffected — `agent-identity`
  already says the token is opaque to it — but the fixtures have to say
  something true.
- **An open decision is now closed.** The handoff asked whether token 1309 is
  encoded as decimal or hex CIS-2. It is neither: the badge check takes the
  CIS-8004 token address, and the numeric id is only an input to `agent_of`,
  which is used once to produce fixtures.

### Known behaviour, documented rather than fixed

**The card is served through a cache.** The registry fetches the agent's card
from a raw gist URL, and that is cached, so a card edited moments ago can still
hash-match for a short while — a just-broken agent can briefly still pass. This
is not worth fighting: villain 1484 is permanently broken, so the game's cast is
unaffected. Worth knowing before somebody edits a card and wonders why nothing
changed.

### Recorded assumptions

- **`badge_embedding` is not a check.** The registry's `checks` object is mostly
  booleans but carries one string value, `"extension"`. Only the boolean entries
  become checks; the rest are ignored rather than coerced, so no readout ever
  claims a string passed. Found by reading a real response.
- **Issues are carried, minus the hashes.** Each issue keeps its field,
  severity and message — the "why" — and drops `expected` and `actual`, which
  are long hashes meaningful only to the registry.
- **`initialize` is sent once per process**, not per request, and re-sent if a
  call fails in a way that suggests the session is gone.
- **The claimed token's format is checked before calling** — short base58, no
  scheme, no composite CAIP form — because a malformed id makes the registry
  answer 200 with plain English prose rather than JSON.
- **A reply that is not JSON is an outage, not a verdict.** The registry answers
  malformed input with prose at HTTP 200, so parsing failure is treated the same
  as the service being unreachable.

### Open decisions, left open

- **Whether results are cached on the server.** Not decided here, and nothing
  depends on an answer: every verification asks the registry, which is the
  default the request named. Caching would be a change of its own, and it would
  have to answer what a cached outage means.
