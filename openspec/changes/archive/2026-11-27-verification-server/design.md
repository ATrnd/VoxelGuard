# Design

## Context

See proposal.md — Why, and the fixtures table there. This section records the
registry's surface as it was observed live, because nothing else in the project
documents it and the next person will need it.

### The registry, as established by live read-only calls

**Endpoint** `https://agent-registry-mcp.concordium.com/mcp` — an MCP server
(`concordium-agent-registry-mcp 0.1.0`), reachable with plain JSON-RPC over
`POST`. Asked for protocol `2025-06-18`, it negotiated down to `2024-11-05`.
`initialize` returned `200 application/json`, **issued no session id, and never
used event-stream framing** — which is what this deployment does today, not what
the protocol allows. The client handles the general case; see the decision
below.

**The call that matters** — `check_badge`, whose schema is
`{ id: string, network: 'devnet' | 'testnet' | 'mainnet' }` with
`additionalProperties: false`. `id` takes either form:

- a **CIS-8004 badge token address**, short base58 (`JyP9USAPxy4jtXQMrtKT9`) —
  returns one agent, flat. **This is the form the server uses.**
- a Concordium **account address**, full base58 — returns every agent that
  account owns, wrapped in `{ agents: [...] }`. Not used: it answers a different
  question and the game asks about one agent.

It does **not** accept a numeric token id (`"1484"`) or a CAIP-style composite.
Both error.

**The flat response**, fields the server reads:

```
token_id, token_address, agent_uri, http_status, card_sha256,
on_chain: { owner_account, status, agent_uri, metadata_hash_hex },
checks:   { on_chain_agent_found, status_active, has_agent_uri, card_fetched,
            hash_matches_on_chain, badge_present, badge_embedding,
            badge_well_formed, token_address_matches, owner_matches,
            contracts_match, verify_present, extension_conformant,
            verification_present, verify_url_matches },
badge_valid, issues: [{ severity, field, message, expected, actual }],
network, expected
```

**Resolving a numeric id** — `agent_of` takes `{ token_id }` (decimal string or
integer), not `id`, and returns the record including `token_address`. Used
**once, by hand**, to produce the two fixtures; never at request time.

**Failure behaviour, which drives most of the design:**

- No retries anywhere in the protocol, and no client timeout by default.
- Round trips observed: ~45 ms for an error, 50–300 ms for a real lookup.
- **A malformed `id` returns `200 OK` with plain English prose**, not JSON —
  `"config error: \`1484\` is neither a CIS-8004 badge token address nor a
  Concordium account address"`. Parsing it throws. This is why malformed claims
  are refused before the call and why a parse failure maps to `unavailable`.

## Goals / Non-Goals

**Goals:**

- Turn what the registry reports into the result the game already understands,
  with the four outcomes exactly as specified.
- Make an outage impossible to mistake for a verdict, at every layer.
- Keep every standard check offline.
- Add no dependency.

**Non-Goals:**

- No caching. Every verification asks. The decision is open and nothing here
  forecloses it.
- No retries. One call, one answer; a failure is `unavailable` and the player
  can press Verify again, which the game already allows after an outage.
- No account-address form, no agent listing, no history.
- No web-side port. Slice 3.

## Decisions

### Plain `fetch`, no MCP SDK — but the protocol handled properly

Dependency-free, and **not** a client that works only because this server
happens to be lenient. Observation: today's endpoint answers `initialize` with
`200 application/json` and issues no session id. That is what it does now, not
what the protocol permits, so the client implements the protocol rather than the
observation.

**The handshake.** `initialize` with a protocol version and client info, then the
`notifications/initialized` notification, before any `tools/call`. Done once per
process, not per verification.

**The session id.** If `initialize` returns an `Mcp-Session-Id` header, every
later request carries it. If it does not, none do. A `404` on a later call means
the session was dropped, so the handshake runs again once and the call is
retried — that is session recovery, not a retry of a failed badge check.

**The protocol version.** Sent on `initialize`, and the version the server
answers with is what later requests declare in `MCP-Protocol-Version`. The
observed server negotiates down to `2024-11-05`; the client records what it was
given rather than asserting what it asked for.

**JSON or an event stream.** `Accept` is
`application/json, text/event-stream`, and either may come back. A JSON body is
parsed directly. An `text/event-stream` body is read to the end and the `data:`
lines are reassembled into the JSON-RPC message — enough to find the one
response to the one request, which is all a single `tools/call` needs. No
persistent stream, no reconnection, no `Last-Event-ID`.

**Anything unexpected is an outage.** A missing session where one is required,
an unparseable event stream, a JSON-RPC `error` member, a response id that does
not match the request, a `result` without the expected content, a non-2xx
status, a body that is prose rather than JSON — each becomes `unavailable` with
a reason. **Never a crash, and never a verdict.** That rule is what makes a
hand-rolled client acceptable: the failure mode of any protocol surprise is the
same as the registry being down, which the game already handles.

**And it stays swappable.** All of the above lives behind the one-method
`BadgeCheck` interface. If the registry starts doing something this client does
not handle, the official SDK goes in as a second implementation of the same
interface — one file, no change above it. The real-network check is what would
notice.

The official SDK would add 95 packages — express, hono, cors, jose, ajv among
them — to a server that has one dependency and will hold the facilitator key.
That is the trade: about sixty lines of protocol handling, tested against
stand-ins, against ninety-five packages on the key-holding machine.

### The mapping, in one place and in a fixed order

```
claimed token absent                 -> failed,      stranger   (no call made)
claimed token malformed              -> rejected request        (no call made)
checks.on_chain_agent_found === false -> failed,      stranger
checks.card_fetched === false         -> unavailable, reason
badge_valid === true                  -> passed,      legit
otherwise                             -> failed,      villain
timeout | network error | not JSON    -> unavailable, reason
```

Order matters and is the point: **not-found is read before card-fetched, and
card-fetched before `badge_valid`**, so an agent nobody registered is a stranger
rather than a villain, and an unreachable card is an outage rather than a
verdict. `otherwise -> villain` is deliberately last: it catches every way a
badge can be broken that is not an outage, including ones the registry may add.

Written as one function from the report to a result, so the order is readable in
one place and testable without a network.

### `badge_embedding` is not a check

The registry's `checks` object is *mostly* booleans and carries one string:
`badge_embedding: "extension"`. So the mapping takes only the entries whose
value is a boolean, and ignores the rest rather than coercing them — otherwise a
readout would eventually claim that `"extension"` passed.

Found by reading a real response, not from documentation. A test pins it: given
a report with a non-boolean entry, it does not appear among the checks.

### Issues are carried without their hashes

Each issue keeps `field`, `severity` and `message` — which is the "why" a screen
would show. `expected` and `actual` are dropped: they are 64-character hashes
whose meaning is internal to the registry, and the message already says what
went wrong.

### The checks live in the shared vocabulary

The check type goes in `@voxel-guard/shared-types` beside `VerificationResult`,
because the server produces it and the browser will display it. Slice 1 is what
makes that possible; this is the first thing to use it.

Shape — plain data, nothing clever:

```
VerificationCheck = { name: string, passed: boolean }
VerificationIssue = { field: string, severity: string, message: string }
```

`passed` and `failed` results gain `checks` and `issues`; `unavailable` gains
neither, which is the spec requirement made structural: the union's
`unavailable` branch has nowhere to put them.

### The endpoint rejects, rather than ignores, anything extra

`POST /verify` takes a body with exactly one key, `claimedToken`, whose value is
a token address or `null`. Validation is explicit about three different
failures — not JSON, unknown field present, claimed token malformed — and each
is a 400 naming what was wrong.

Rejecting an unknown field rather than ignoring it is the deliberate part: a
request carrying `role` or `outcome` is somebody misunderstanding who decides,
and silently dropping it would hide that. This is the core rule — verification
results come from the server — enforced at the door.

A rejected request and an `unavailable` result are different answers with
different shapes, so nothing downstream can confuse "you asked wrongly" with
"the check could not be run".

### The token address format is checked before calling

Short base58, no scheme, no slash, no colon, within a plausible length. Not a
full CIS-8004 validation — the registry is the authority on that — but enough
that a malformed claim never produces the prose-at-200 response that would
otherwise have to be treated as an outage.

### Timeout, the same way as the chain client

`server-foundation` established the pattern and it is reused: race the call
against our own timer, turn anything thrown into a reason, and never let the
registry's slowness reach the caller. The timeout gets its own setting with a
default, alongside the existing node timeout.

### Fixtures, not lookups

1309 → `JyP9USAPxy4jtXQMrtKT9` and 1484 → `JyP9XjhfyVMA6MyyU4S8Y` are written
down as constants in the test fixtures. Resolving them at test time would mean a
second network call and would make the offline guarantee harder to keep.

The dev harness's claimed tokens change from `'1309'` to the address, because a
claimed token is now a token address. The game core does not care —
`agent-identity` already says the token is opaque to it — but the fixtures
should not say something false.

## Risks / Trade-offs

- **The registry is a third-party service on a public URL** → every failure mode
  is `unavailable` with a reason, the server keeps running, and the player can
  retry. That is the whole reason the outage path was specified first.
- **No retry means a single blip shows as unavailable** → acceptable: the game
  already treats an outage as retryable and the player is in control. Retries
  would also need to answer what a retry storm does to a shared public service.
- **The card is served through a cache**, so a just-broken card can still pass
  briefly → documented in the proposal; 1484 is permanently broken, so the cast
  is unaffected.
- **A protocol change breaks the hand-rolled client** → the handshake, the
  session id, the negotiated version and both response framings are implemented
  rather than assumed, every surprise maps to `unavailable`, and the interface
  makes the SDK a one-file swap. The real-network check is what notices.
- **The `otherwise -> villain` branch is broad** → that is intended, but it
  means a future registry change could turn an outage-ish condition into a
  villain. Mitigated by reading `card_fetched` first and by a test per branch.

## Migration Plan

None. Nothing persists, no API anybody depends on changes, and the stand-in
verification service in `dev` keeps working untouched — it implements the same
port and this change does not remove it.

## Open Questions

- **Whether results are cached on the server**, as the proposal records. Caching
  an outage is the part that needs thought, which is why it is not folded in
  here.
- Whether the server should ever use the account-address form to list an
  owner's agents. Nothing in the game asks that question today.
