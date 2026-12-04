# Design

## Where the limit lives

`readBody` grows one parameter:

```ts
async function readBody(request: IncomingMessage, limit: number): Promise<string | null>
```

Every call site passes one explicitly. There is **no default**, and that is the
design decision rather than an omission: a default is how `/age-check/finish`
acquired a 4 KiB cap nobody chose for it. Making the limit a required argument
means the next route added has to say what its largest legitimate body is, and
cannot inherit an answer from a route that takes an order reference.

Two named constants, so the reason is readable at the call site:

```ts
const MAX_BODY_BYTES = 4096;        // one token address, one order reference, one session
const MAX_PROOF_BODY_BYTES = 65536; // one zero-knowledge presentation
```

`MAX_PROOF_BODY_BYTES` is used at exactly one call site. A second route wanting
it would be a signal to re-read this file, not to add a third constant.

## Why not a per-route table

A map from route to limit was considered and rejected. Seven of the eight call
sites want the same number, the table would have to be kept in step with the
routing by hand, and a route missing from it would need a default — which is the
thing that caused this. An explicit argument at each site cannot fall out of
step with the site it is at.

## Why the limit is not a setting

`config.ts` would have to validate it, `.env.example` would have to name it, and
an operator would have to choose it with no information about presentation
sizes. The failure mode is already known from `AGE_MINIMUM_YEARS`: a required
setting left at a wrong value silently refuses every player
(`age-proof-browser` §4.3 exists to restore it). The size of a proof is fixed by
the protocol, so it belongs in the code that reads the proof.

## What the 413 says, and what it must not say

The message stays `the request body is too large`. It does **not** name the
limit and does **not** name the size received.

That is deliberate, and it is the one place this change resists an obvious
improvement. Naming the limit would tell an unauthenticated caller exactly how
much memory they may make the server buffer per request. Naming the received
size is harmless on its own but invites the next step, which is echoing part of
the body. The operator learns the real size from the browser's network panel in
§4.2, where they are already standing — a place that costs the server nothing.

## Why the browser is not changed

A 413 on finish already reads correctly. `age-check.ts:352` falls through to
`!response.ok` and answers `judged: 'unreachable'` with "the server reported a
problem".

`unreachable` rather than `failed` is the distinction that matters, and it held
by hand: the page said the server had a problem and left the feature locked. A
413 says nothing whatever about a player's age, and a gate that read it as
`failed` would refuse a player for a reason that is entirely ours. The test
added below pins 413 specifically, because it reached that answer through a
catch-all branch rather than through a case anybody wrote for it — and a
catch-all is correct right up until somebody adds a branch above it.

## The exclusivity test, and why the existing ones were not enough

`age-claims.test.ts` already pins 2026-12-03 and asserts that a holder born
2008-12-03 passes while 2008-12-04 is refused. The arithmetic is identical to
the new case, so the new case proves nothing new about the SDK.

What it proves is about **our reading of the wallet**. On 2026-12-04 the
extension displayed `Dec 05 2008` as the range's late end, and a date shown in a
UI is ambiguous between "the last date that qualifies" and "the first date that
does not". Those differ by one person on one day. The test pins the day the
wallet was asked on and asserts 2008-12-04 passes while **2008-12-05** — the
date displayed — is refused, which fixes the reading as exclusive against an
observed string rather than against the library's source.

The local-time caveat in `age-claims.ts` still stands and is still recorded in
`obligations.md`. This test does not close it; it pins the boundary on the
server's own clock, which is the clock that decides.

## What the stand-ins should have been

The root cause is that `age-http.test.ts` posts presentations that are the right
*shape* and the wrong *magnitude*. Fixing the limit without fixing that would
leave the same blind spot one order of magnitude up.

So the accepted-body test is built from a presentation-shaped object padded to a
realistic size — not a 60 KiB string, which would pass the size assertion while
failing to resemble anything. The padding sits where a proof's bulk really sits,
in hex-encoded proof values, so the body is both large and plausible, and
`readAgeFinishRequest` still has to accept it as an object with the two fields
it requires.

This is not a claim that the fixture is byte-accurate against a real wallet. It
is a fixture that is large enough to have caught the bug, which is the property
it was missing.
