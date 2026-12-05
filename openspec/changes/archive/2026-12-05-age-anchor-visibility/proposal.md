# Proposal

## Why

§4.2 of the age-check round proved the audit anchor is written correctly and
that **nobody can find it**. The operator watched the server and saw nothing
worth noticing; confirming that `79843c2e…66db` carried trust-log entry 19's
record hash took reading the facilitator's account history off the chain by
hand. Two things cause that. The success line goes out through `console.error`,
unprefixed and lowercase, so it reads as an error or is missed — and it arrives
well after the page already said `passed`, **14 s on §4.2's pass and 72 s on
§4.3's**, a spread wide enough that no operator can learn an interval to wait,
so "nothing appeared" is never evidence. And once the line has scrolled away
there is no record of the anchor at all: the transaction hash is deliberately
absent from the trust-log entry and from `AgeOutcome`, and nothing else keeps
it.

Nothing is broken, which is why this was deferred out of `age-proof-browser`
rather than treated as urgent. What is missing is reporting.

## What Changes

Three parts, all additive, server-only, **spending nothing** — every chain read
involved is free and no transaction is submitted anywhere in this change.

- **The audit anchor's success line is labelled.** It names itself as an age
  audit anchor, carries the audit-record hash alongside the transaction, and is
  no longer mistakable for an error.
- **The server keeps an index of the audit anchors it writes** — a file of its
  own beside the record's index, each entry holding the transaction, the
  record hash **decoded from the bytes that were actually registered**, and
  when it was submitted. This is the half that makes an anchor findable
  afterwards rather than only in the instant it is written. An entry means
  *submitted*: age anchoring waits for no finalisation, and this change does
  not make it start.
- **`preflight:anchor` lists the recent audit anchors** and confirms each
  against the chain by its stored hash, decoding the registered bytes and
  checking they are a `CCDVAA` version 1 carrying the hash the index recorded.
  It also accepts a transaction hash by hand, so an operator can resolve a
  known-but-unlabelled anchor to the record hash it carries — which is what
  recovers the two anchors written before the index existed.

No breaking changes. No shape the browser sees changes, no route changes, and
no field is added to a trust-log entry or to `AgeOutcome`.

### Deliberately not done

- **The transaction is not put in the trust-log entry or in `AgeOutcome`.**
  Those field lists are fixed by the same compile-time proofs that keep
  personal data out, and widening them for an operator's convenience is how
  those proofs stop meaning anything.
- **No external indexer.** CCDScan's GraphQL and wallet-proxy's
  `accTransactions` were already considered and rejected in
  `archive/2026-12-03-log-anchor/design.md`. They are also what listing *from
  the chain* would require: the installed `@concordium/web-sdk` 12.1.0 gRPC
  client cannot enumerate an account's past transactions at all — only
  `getBlockItemStatus(hash)`, which needs the hash, and a pending-only
  `getAccountNonFinalizedTransactions`. That is why the server indexes what it
  writes instead of discovering it later.
- **The audit anchor still has no back-link**, unlike the record's anchors, so
  a lost index cannot be rebuilt from the chain. That is the deeper discovery
  problem; it stays recorded in `docs/handoff/obligations.md` and is not what
  this change is for.

## Capabilities

### New Capabilities

None. Every requirement here belongs to a capability that already owns the
behaviour.

### Modified Capabilities

- `age-proof`: it is the sole owner of the audit anchor's behaviour
  (`spec.md:197`). Gains requirements for the labelled success line, for the
  anchor being indexed when it is submitted, for the indexed hash being the one
  the registered bytes carry, and for an index failure never changing an
  outcome.
- `server-runtime`: gains a requirement placing the audit-anchor index file
  beside the record's, derived from the server's own installed location — the
  same obligation `spec.md:852` already carries for the record's index — and
  the requirements for what `preflight:anchor` reports, which no spec currently
  owns.
- `trust-anchor`: one **MODIFIED** requirement. `spec.md:310` is headed "An
  anchor that is not the record's head is neither indexed nor part of a
  standing", while its normative prose scopes that to *the record's* anchor
  index. The prose already permits this change; the heading, read alone, denies
  it. The heading is left byte-identical, so the delta stays a clean MODIFIED
  rather than a rename, and the prose is extended to carry the scope
  explicitly: a separate record of anchors written about something else is
  permitted, and is never read when a standing is decided. Both existing
  guarantees are restated unchanged.

## Impact

**Code** — `server/src/age-anchoring.ts` (the labelled line, the index
append), a new `server/src/age-anchor-index.ts` with its test,
`server/src/index.ts` (one more field wired into `createAgeAnchoring`), and
`server/src/anchor-preflight.script.ts` (a new section and its first use of
`process.argv`). A new untracked data file, `server/.age-anchors.jsonl`,
alongside the existing `server/.anchors.jsonl`.

**Not touched** — no route, no `packages/shared-types`, no `web`, no `agent`.
The `Anchor` type stays as it is: an audit anchor has no position in a chain and
so does not fit it, and the new entry type stays server-local because the
browser has no use for it.

**Dependencies** — none added. `VerificationAuditRecordV1.decodeAnchor` and the
single-hash `getBlockItemStatus` read are both already in use.

**Cost** — nothing. The only new chain traffic is free reads, and
`preflight:anchor` keeps its guarantee of submitting nothing.

**The by-hand step is a terminal one, not a browser one.** Checked while
planning: **there is no free by-hand age check.** No setting gates whether the
age anchors are really submitted, the request anchor is submitted and waited to
finalisation *before* the wallet is asked, and the harness has no stand-in
wallet or age-check port mounted in the browser. So a real pass costs ~8.85 CCD
and a refusal ~4.43. This change's by-hand confirmation is instead
`preflight:anchor` run against the real chain — free — including resolving the
real audit anchor `79843c2e…66db` by hand to the record hash it carries, which
exercises the listing's chain read against a genuine anchor.

That leaves one thing proven by test but not by hand: **the labelled line and
the index entry as they appear beside a real audit anchor.** Seeing those needs
an age check that spends. It is left to the next paid age check — owed anyway
for the unproven `failed` verdict in `docs/handoff/obligations.md` — rather
than paid for here, and is written down as owed rather than quietly skipped.
