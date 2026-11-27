# Design

## Context

See proposal.md — Why. What shapes the approach, all of it observed:

- **`VerificationPort` is already the right shape.** `verify(agent) =>
  Promise<VerificationResult>`, and `VerificationResult` now lives in
  `@voxel-guard/shared-types`, which both sides import. There is nothing to
  negotiate: the port returns the type the endpoint produces.
- **The endpoint is strict by design.** `POST /verify` takes a body with exactly
  one key, `claimedToken`, a token address or `null`; anything else is a 400.
  Slice 2 made that a requirement precisely so a verdict cannot be smuggled in —
  which means this port has to be exact, and a 400 means *we* got it wrong.
- **`vite/client` types are already configured** in `web/tsconfig.json`, so
  `import.meta.env.VITE_SERVER_URL` is typed with no extra setup.
- **The harness page cannot import `services`.** `dev-round-page` put a
  `no-restricted-imports` rule on `web/src/dev/round-page.ts` so the page speaks
  only `RoundRuntime`. The session module is the exemption.
- **`services` may import `@voxel-guard/shared-types`**: slice 1 named it in the
  allow list alongside `game` and `dev`.

## Goals / Non-Goals

**Goals:**

- Implement the port so the game cannot tell the difference between a real
  verification and a stand-in, except that one is true.
- Make every network failure mode a value, as the chain client and the registry
  client already do.
- Validate the reply, so a deployment skew reads as an outage rather than
  corrupting a round.
- Make a request *we* got wrong impossible to miss.

**Non-Goals:**

- No retries, no caching, no request de-duplication. The runtime already refuses
  a second verification of the same agent while one is running.
- No payment or delivery port. Those stay stood in.
- No player-facing anything.
- No change to the endpoint. If this slice wants the endpoint to differ, that is
  a finding to report, not a change to make here.

## Decisions

### The port is a function of its settings, and holds nothing

```
createVerificationPort({ serverUrl, timeoutMs }): VerificationPort
```

No module-level state, no cached client, nothing to reset between rounds. The
harness builds one per session and `main.ts` will build one per page; neither
needs to know anything else.

### Validation is a type guard, and it is the whole trust boundary

One function — `asVerificationResult(body: unknown): VerificationResult | null`
— is the only way a reply becomes a result. It checks:

- `outcome` is `passed`, `failed` or `unavailable`;
- `passed` carries `role === 'legit'`;
- `failed` carries `role` of `villain` or `stranger`;
- `unavailable` carries a string `reason` and **no** `role`;
- `checks` and `issues`, where present, are arrays of the right shape.

`null` means "the server did not answer", which the caller turns into
`unavailable`. **A contradictory reply is rejected, not repaired** — a body
claiming `passed` with `role: 'villain'` is exactly what the game's type makes
unrepresentable, and accepting it would import a contradiction the core spent
four changes making impossible.

Worth being explicit about what this is *not*: it is not defending against a
hostile server. The server is ours. It is defending against **a different
version of ours**, which is a real and ordinary thing.

### Every failure is the same answer, with a different reason

```
cannot connect          -> unavailable  "the verification service could not be reached"
timed out               -> unavailable  "the verification service did not answer in time"
non-OK (not 400)        -> unavailable  "the verification service reported a problem"
400                     -> unavailable  "the verification request was rejected"  + loud log
body is not JSON        -> unavailable  "the verification service answered with something unexpected"
body fails validation   -> unavailable  "the verification service answered with something unexpected"
```

The reasons are short, written by us, and never built from the response body — a
server error page could contain anything, and a reason is read by a person.

### The 400 is the interesting one

A 400 from this endpoint can only mean the browser sent something the endpoint
refuses: an unknown field, a claim that is not a token address, a body that is
not an object. **None of those is the player's fault or the network's — it is
our bug.**

So it is handled twice:

- **To the game**: `unavailable`. There is nothing else it could be. The game
  has exactly three outcomes and "the client is broken" is not a verdict about
  an agent.
- **To whoever is developing**: `console.error` with the status and the server's
  own `error` text, and in the harness an activity entry that says the *request*
  was wrong rather than that the check was unavailable.

The alternative — treating a 400 as an ordinary outage — was rejected because it
is indistinguishable from a flaky service, and this project has already been
bitten once by a guarantee that quietly enforced nothing.

### The timeout is ours, because `fetch` has none

`AbortSignal.timeout(ms)` passed to `fetch`, plus the same catch-all that turns
anything thrown into a reason. A browser tab waiting forever on a server
somebody forgot to start is the worst of the failure modes and the easiest to
prevent.

### The switch lives in the session, not the page

The harness's `Cast` gains one field — which verification to use — and
`createRoundSession` assembles the parts:

```
verification: cast.realVerification
  ? createVerificationPort({ serverUrl, timeoutMs })   // from `services`
  : fakes.verification,                                 // from `dev`
payment:  fakes.payment,
delivery: fakes.delivery,
```

The page gets a checkbox and never learns what is behind it. This is not a
workaround for the lint rule — it is the rule working: the page speaks
`RoundRuntime`, and what the runtime is made of is somebody else's business.

Changing the switch starts a fresh session, exactly as changing the cast already
does, because the services are built when the session is.

### The dev server is pinned, so a port clash cannot masquerade as CORS

`web/vite.config.ts` gains `server: { port: 5173, strictPort: true }`.

Vite's default behaviour — take the next free port — is friendly for a static
site and actively harmful here: the origin changes, the server's one allowed
origin no longer matches, the browser refuses the reply, and the game reports an
outage whose real cause is a port number. The failure would be silent, remote
from its cause, and permanent.

`strictPort` turns that into an immediate, loud startup failure naming the port.
Of the two ways to be wrong, "it will not start" is much the better one.

### Where the address comes from

`VITE_SERVER_URL`, defaulting to `http://127.0.0.1:8787`. Read in the session
module and in `main.ts` — not inside the port, which takes it as a parameter, so
the port is testable without touching `import.meta.env`.

`127.0.0.1` rather than `localhost` because that is what the server binds to,
and on some machines they resolve differently.

## Risks / Trade-offs

- **CORS has to be configured consistently or nothing works** → the likeliest
  cause, Vite drifting to another port, is now prevented by `strictPort`, which
  fails loudly instead. What remains is somebody deliberately changing one of
  the two settings, which the README covers. Papering over it would mean
  allowing more origins on a server that will hold a key.
- **A browser request failing for a reason we cannot see** (CORS, a proxy, an
  extension) all arrives as the same `TypeError` → the reason says the service
  could not be reached, and the console carries whatever detail there was. The
  harness is where this gets diagnosed, which is what it is for.
- **Validation could reject a reply from a *newer* server** that adds a field →
  the guard checks the fields it needs and ignores unknown ones, so a server
  adding information stays compatible. Only a *contradictory* or *missing*
  field is rejected.
- **No retries means a blip reads as an outage** → the game already treats an
  outage as retryable and the player is in control. Same decision as slice 2.

## Migration Plan

None. The stand-in verification port stays exactly where it is and keeps
working; this adds an alternative. Rollback is deleting one module and one cast
field.

## Open Questions

- **Whether `main.ts` should now wire a real verification port for players.** It
  could, but the round would have no payment or delivery, so the result would be
  a page that verifies and then cannot proceed. The honest answer is to wire the
  entry when a round can be completed, which is the payment change's business —
  the obligation the handoff already carries.
