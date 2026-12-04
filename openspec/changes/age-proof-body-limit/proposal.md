# Proposal

## Why

**A real proof cannot reach the server.** On 2026-12-04, `age-proof-browser`
§4.2 approved a proof in a real Concordium wallet for the first time. The
extension built it and reported success. `POST /age-check/finish` answered
**413 Payload Too Large** and the proof was never judged.

The cause is one number. `readBody` caps every request at `MAX_BODY_BYTES =
4096` (`server/src/http.ts:78`), and a real `VerifiablePresentationV1` is
larger than that — it carries the echoed request, the credential DIDs, the
commitments and the zero-knowledge range proof itself, hex-encoded. 4 KiB is a
sensible cap for a body that may hold one token address or one order reference.
It was never a cap anybody chose for a proof; the proof route simply inherited
it.

**No test caught it because every stand-in proof was small.** `age-http.test.ts`
posts presentations of a few hundred bytes, which is the right shape and the
wrong size, and size was the one property no case asserted. That is the lesson
worth more than the fix: a stand-in that differs from the real thing only in
magnitude will pass every test and fail on the first real attempt.

**It cost a request anchor, about 5.8 CCD**, and it blocks §4.2 — the one task
`age-proof-browser` exists to demonstrate.

## As small as it can be

This change does one thing: **give `/age-check/finish` a body limit sized for a
real proof, and leave every other route's limit exactly where it is.**

It is deliberately **server-only**. The browser behaved correctly: the page
showed "the server reported a problem" and unlocked nothing, which is the right
reading of a 413. Nothing in `web` needs to change, and the one web-side task
below adds a test rather than behaviour.

It does **not** make the limit configurable. A setting would be a policy
decision handed to an operator who has no basis for making it, and a required
setting left wrong is exactly the failure mode `AGE_MINIMUM_YEARS` already
carries (`age-proof-browser` §4.3). The size of a presentation is a property of
the protocol, not of a deployment.

It does **not** raise the limit globally. A single cap serving both a route that
takes one order reference and a route that takes a zero-knowledge proof means
one of the two is wrong, and the route that takes a reference is the one an
attacker can reach without a session.

It does **not** touch judging, anchoring, the gate or the log. The proof that
was refused never reached any of them.

## The number, and why it is that number

**65,536 bytes (64 KiB) on `/age-check/finish`. 4,096 bytes everywhere else,
unchanged.**

What is actually known, and what is inferred, kept apart:

- **Observed:** a real single-statement presentation is **larger than 4,096
  bytes.** That is the whole of the measurement — a 413 says the body passed the
  cap, not how far past it went.
- **Inferred from the protocol:** the body is dominated by the range proof over
  one attribute, plus the credential commitments and the echoed request, all
  hex-encoded. That puts a one-statement presentation in **single-digit
  kilobytes**, consistent with 4 KiB being just short.

64 KiB is therefore **about an order of magnitude of headroom** over the
expected size — enough for several statements, a longer issuer list, or a
larger proof encoding, without a second round of this change.

**Why not far larger.** `/age-check/finish` is reachable by anyone who can
reach the server, and `readBody` buffers the body in memory before anything
parses or authenticates it. The cap multiplied by `AGE_MAX_CHECKS_IN_FLIGHT`
bounds what a caller can make the server hold at once; at 64 KiB that product
is kilobytes. At 10 MiB it would be megabytes, for no gain — a presentation that
large would mean we had misread the protocol, and failing loudly is better than
buffering it.

**The real size is still owed.** This change makes §4.2 possible; it does not
measure what it let through. §4.2's steps now include reading the request's size
off the browser's network panel and recording it, so the number above can be
confirmed against a presentation rather than against its lower bound. If the
real figure lands anywhere near 64 KiB, that is a finding and not a tidy-up.

## The second thing the round put a number on

The wallet showed the range's late end as **Dec 05 2008** on 2026-12-04, with
`AGE_MINIMUM_YEARS` at 18. That is the bound being **exclusive** — a holder born
2008-12-04 meets 18 and one born 2008-12-05 does not — which `age-claims.ts`
documents and `age-proof`'s spec already requires.

It is already tested, pinned to 2026-12-03. The gap is that the assertion has
never been tied to a bound a **real wallet displayed**. So one test is added at
the pinned day the wallet was actually asked on. **No requirement changes**:
this confirms an existing one against new evidence, which is the cheapest kind
of test to have and the easiest to never write.

## What this unblocks

`age-proof-browser` §4.2 retried, and nothing else. **Neither change is
archived** until a real proof passes end to end and the operator confirms it —
archiving either beforehand would record as demonstrated the one thing the round
exists to demonstrate.
