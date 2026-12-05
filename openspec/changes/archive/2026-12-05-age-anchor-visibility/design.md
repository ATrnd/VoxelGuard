# Design

## Context

See `proposal.md` — Why. The constraints that actually shape the approach, all
checked while planning rather than assumed:

- **`createAgeAnchoring` waits for no finalisation, on purpose.** Its own
  header says so: it submits, reports, and is done. The success line fires the
  moment the submitter returns a transaction hash, and nothing in that file
  reads bytes back off the chain or compares them. The request-anchor path is
  the opposite — it submits *and* waits, which is why a begin is slow and why
  the audit anchor was built not to be.
- **`AgeAnchoring.anchor` is `(bytes: Uint8Array) => void`** — synchronous,
  returning nothing, never throwing, with its work folded into a module-local
  `pending` that `drained()` awaits. Anything added here has to keep all four
  of those properties.
- **The installed `@concordium/web-sdk` 12.1.0 cannot list an account's past
  transactions.** Only `getBlockItemStatus(hash)`, which needs the hash, and a
  pending-only `getAccountNonFinalizedTransactions`. Listing from the address
  alone would mean a block-by-block scan with `getFinalizedBlocksFrom` plus
  per-block `getBlockTransactionEvents` and client-side sender filtering.
- **The record's anchor index is the shape to copy.** `createAnchorIndex(path)`
  over a JSON-Lines file at an absolute path derived from `import.meta.url`,
  `ENOENT` meaning empty, any unparseable line making the whole file an outage,
  appends serialised through an internal queue, and refusal reasons as fixed
  in-module constants that never carry a system message.
- **`anchor-preflight.script.ts` reads only and needs no running server.** It
  prints through one `say(label, value)` helper, collects `problems` and ends
  `ready` or `NOT ready`, and today reads no `process.argv` at all.
- **There is no free by-hand age check.** No setting gates whether the age
  anchors are really submitted; the request anchor submits and finalises before
  the wallet is asked; and the harness mounts the real ports, with no stand-in
  wallet or age-check port. See `proposal.md` — Impact.

## Goals / Non-Goals

**Goals:**

- An operator watching the server sees the audit anchor and does not read it as
  an error.
- An audit anchor is findable *after* the moment it was written, with the
  record hash it carries.
- Every chain interaction in this change is a free read.

**Non-Goals:**

- Making the audit anchor wait for finalisation. The index records a
  submission; confirming it is the pre-flight's job, done later and for free.
- Rebuilding a lost index from the chain. An audit anchor has no back-link, so
  this is impossible without a full scan; it stays an obligation.
- Any new signing path, route, or browser-visible shape.

## Decisions

### The index is appended on submission, not on confirmation

`next.md` sketched this as "append once the chain has confirmed it". That would
undo `createAgeAnchoring`'s deliberate no-finalisation property and put a wait
on the path that follows a pass.

Instead the entry is written when the submitter returns a transaction, and
means exactly "this was accepted for submission". Confirmation moves to
`preflight:anchor`, which re-reads each listed transaction for free at the
moment someone actually looks. This is strictly better than confirming at write
time: a write-time check could only prove finalisation seconds after
submission, whereas the pre-flight's check is as late as the reader wants and
costs the same nothing.

*Alternative considered:* have `age-anchoring` wait, like the request path.
Rejected — it slows the pass path and contradicts the file's stated design for
an operator's benefit only.

### The indexed hash is decoded from the bytes, not passed in by the caller

`anchor(bytes)` already holds the registered bytes, and
`VerificationAuditRecordV1.decodeAnchor` turns them back into
`{hash, type, version}` — a pattern already proven in `age-anchoring.test.ts`.
Decoding means the index records **what the bytes say**, not what the caller
claimed, so an index entry and the chain cannot disagree about which record
hash an anchor covers unless the chain itself disagrees.

*Alternative considered:* thread `AgeChecked.recordHash` through
`createAgeJudging` into `anchor(bytes, hash)`. Rejected — more wiring, a wider
signature, and it makes the index trust its caller for the one fact the whole
feature is about.

### The report stays a single `report` sink, and is fixed by labelling

The module takes one `report: (message: string) => void`, wired in `index.ts`
to a `console.error` closure shared with its two failure messages. The success
line is labelled with the `[voxel-guard/server]` prefix the repo already uses
for its startup and refusal lines, names itself an age audit anchor, and
carries both hashes.

*Alternative considered:* a second sink routing success to `stdout` so it is
not on the error stream at all. Rejected for now — it widens `AgeAnchoring`'s
parts from three fields to four and splits "the one place this transaction is
named", while an operator reading an interleaved terminal gains nothing the
label does not already give. Worth revisiting only if a real operator still
misses the labelled line.

### A separate file, not the record's index

`.age-anchors.jsonl` beside `.anchors.jsonl`, same absolute-from-module-URL
resolution, same JSON-Lines append-only format, same outage-not-empty rule.

A separate file is required, not merely tidier: `trust-anchor`'s standing is
decided from the record's index, and `trust-anchor:310` forbids a non-head
anchor entering it. It is also a different shape — the record's `Anchor` has a
`seq` naming its position in a chain of anchors, and an audit anchor has no
position and no predecessor. The new entry type stays server-local rather than
going into `packages/shared-types`, because the browser has no use for it and
`shared-types` is the vocabulary the two *share*.

### The pre-flight's new section reports but does not gate

Only a definite contradiction — registered bytes carrying a different hash, or
being the other kind of anchor — joins `problems` and makes the run `NOT
ready`. An anchor the chain does not know yet, or a read that fails, prints as
unconfirmed and gates nothing. This mirrors the existing treatment of the
record's standing, where `contradicted` is a problem and `unconfirmed` is not,
and it matters because the pre-flight's `NOT ready` exists to stop a round
before it spends — an unconfirmed audit anchor from a past round is no reason
to block a new one. An unreadable index *is* a problem, matching the record
index's existing rule.

### The by-hand transaction argument

`npm run preflight:anchor -- <transaction>` resolves one anchor whether or not
the index has heard of it. This is the half that recovers the two anchors
written before the index existed, and it is the free by-hand step this change
ends with.

## Risks / Trade-offs

- **An index entry can outlive a transaction that never finalised.** → It is
  specified to mean "submitted", not "confirmed", and the pre-flight labels
  each entry with what the chain actually says. The word in the output is
  `unconfirmed`, never silence.
- **A single corrupt line makes the whole index an outage.** → Deliberate, and
  copied from the record's index: mistaking an unreadable file for an empty one
  would report a written anchor as never written. The pre-flight names it as
  needing attention rather than printing "none".
- **A lost or deleted index cannot be rebuilt.** → Accepted and already
  recorded in `docs/handoff/obligations.md`; the by-hand transaction argument
  is the manual fallback, and it is why that argument exists.
- **The labelled line is not confirmed against a real anchor in this change.**
  → Its exact text is proven by test against a stand-in submitter, and the
  real-chain emission runs the identical code. Flagged as owed, to be seen at
  the next paid age check rather than paid for here.
- **`trust-anchor:310`'s heading still reads absolutely.** → Its normative
  prose now says explicitly what it always meant. The heading is left
  byte-identical so the delta is a clean MODIFIED rather than a rename plus a
  modification on one requirement.
- **The pre-flight's requirements land in `server-runtime`.** → No spec owns
  `preflight:anchor` today, and it is not a route. `server-runtime` already
  owns where the record's index file lives, which makes it the nearest real
  home; a new capability for one by-hand script would be worse. Noted in case
  a later change gives the by-hand tooling a capability of its own.

## Migration Plan

None needed. Everything is additive, the new file is created on first append
and treated as empty when absent, and a rollback is a revert: the index file
left behind is read by nothing.
