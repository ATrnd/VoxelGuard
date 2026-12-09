# Design

## Context

See `proposal.md` — Why. The requirements are in `specs/`; this file is only
how, and why this how.

What already exists and shapes the approach:

- `server/src/log-chain.ts` hashes an entry as sha256 over the canonical form
  of `{seq, prev, source, payload}` — everything but `hash` itself, derived as
  `Omit<LogEntry, 'hash'>` so a new field is hashed automatically. Unchanged
  here.
- `server/src/log.ts` holds `server/.log.jsonl`, serialises appends through a
  queue, re-reads the last entry on every append and never memoises it.
  `record()` already returns the entry it wrote — which is already a head —
  and `server/src/recording.ts` discards it.
- `server/src/chain.ts` opens the one shared gRPC client and states in its own
  header that nothing in it sends, signs or submits, and that when the server
  does hold a key this module still will not be where it is used.
- `server/src/facilitator.ts` is where signing lives today, with
  `FACILITATOR_FINALIZATION_TIMEOUT_MS` set explicitly rather than inherited.
- There is no shared deadline helper. `giveUpAfter` + `within` is copied into
  `server/src/chain.ts`, `agent/src/chain.ts` and
  `packages/concordium-registry/src/registry.ts`, deliberately, with reasons
  written locally rather than taken from a library.

What the research proved, in the author's own `research/tier1/lib/anchor.ts`
— a sibling folder on the build machine, not part of this repo:

- `sendRegisterData` builds `Transaction.registerData({ data: new DataBlob(…) })`,
  adds `{sender, nonce, expiry: now + 300 s}`, signs with
  `buildBasicAccountSigner(privateKey)`, submits, and **returns straight after
  `sendTransaction` without waiting for anything**.
- `readRegisterData` is one `getBlockItemStatus(TransactionHash.fromHexString(…))`,
  guarded by `isKnown`, narrowed to `accountTransaction` / `registerData`, with
  the bytes at `summary.dataRegistered.data` as hex. It does not poll.
- Two of its three callers poll unbounded at 1 s. One caps at 60 attempts.
- `MAX_REGISTER_DATA_BYTES = 256`, checked before any network call.
- Proved live: tx `28c393c1…7871`, finalized in 7.4 s, bytes equal byte-for-byte.

Nothing in that folder can **find** past register-data transactions. Every read
is `txHash → getBlockItemStatus`; there is no account-history query, no
wallet-proxy `accTransactions`, no CCDScan GraphQL, and the folder's own notes
record discovery as unresearched. That absence is what shapes the discovery
decision below.

## Goals / Non-Goals

**Goals:**

- A hash the holder of the record cannot rewrite, and a standing that says
  exactly what that hash proves and no more.
- Reuse the proved register-data path, with our own deadline over it.
- Keep every existing invariant: append-only, `note` non-blocking, no entry
  shape changed, no payment ever waiting on anything new.

**Non-Goals:**

- **A portable verifier.** `docs/handoff/obligations.md` defers "what a reader
  outside this repo needs in order to verify a chain", and this change makes
  that question real without answering it. Verification stays a function in
  `server/src`. What this change does give an outsider is enough to check by
  hand: a transaction hash, bytes they can read from any node or explorer, and
  a documented byte format.
- **Recovering anchors from the signing address alone.** That needs an account
  transaction history, which nothing here has validated. See the discovery
  decision.
- **Anchoring the browser's half.** There is no browser-reported entry yet.
- **Any change to how an entry is hashed, positioned or stored.**

## Decisions

### The facilitator signs, through one queue of our own

`CCD_FACILITATOR_ACCOUNT` / `CCD_FACILITATOR_SIGNING_KEY` are already required
settings, already validated by `isAccountAddress` / `isSigningKey`, and the
account already holds CCD and deliberately no EUDemo — and a register-data fee
is paid in CCD. No new secret, nothing to fund, nothing to paste.

*Alternative considered:* a dedicated `CCD_ANCHOR_ACCOUNT`. It buys an address
whose every transaction is an anchor, which would make discovery easier, and it
removes the shared-nonce problem rather than managing it. It costs a key pasted
by hand and a second account to keep funded before a demo. Rejected for now;
the queue below handles the sharing, the back-chain makes discovery workable,
and the format is versioned so moving the signer later changes no bytes. It is
recorded in `docs/handoff/obligations.md` as owed before production, behind an
optional setting, because "nothing else signs from this account" is a much
simpler thing to hold true than a queue.

### One queue over everything that account signs

The facilitator also signs x402 settlements, and two transactions signed at
once from one account are built against the same next nonce — one of them gets
rejected. A payment must never be the one that loses.

The settlement's nonce is fetched inside `@x402/concordium`, which we do not
control. But we do control **our own call into it**: `server/src/facilitator.ts`
is the module that calls `facilitator.settle(...)` from its `POST /settle`
handler, and wrapping that call serialises the whole settlement including
whatever nonce fetch happens inside it. So one `createQueue()` — the same
pattern `log.ts:236` uses for appends — is created once beside the facilitator
and shared by two callers: the settle handler and the anchor writer. `/verify`
is not queued; it signs nothing.

**The queue is held for submission only.** Build, sign and submit inside it;
release before anything waits on the chain. The nonce is consumed at
submission, so the finalisation wait does not need the queue — and if it held
it, an anchor waiting up to the 60 s deadline would block a payment for that
whole time, which would be a worse bug than the one being fixed. So the longest
a payment can wait behind an anchor is one submission.

This replaces the narrower approach of queueing anchors only and relying on the
automatic anchor firing after the payment had finalised. That left a real
window — two concurrent orders — and traded a possible failed anchor for
nothing, when the fix turned out to be one wrapped call.

*Alternative considered:* driving the anchor's nonce ourselves from a counter
rather than `getNextAccountNonce`. Rejected: it only works if nothing else ever
signs from that account, which is exactly the assumption that fails here.

### Anchoring lives in its own module and does not touch `chain.ts`

New: `server/src/anchor.ts` (build bytes, sign, submit, read back, under its
own deadline), `server/src/anchor-index.ts` (the append-only index), and
`server/src/anchor-standing.ts` (pure: entries + an index line + the bytes the
chain holds → a standing).

`chain.ts` keeps its promise not to sign, and the split keeps the only part
with judgement in it — the standing — testable with no node, no key and no
network, which is where the probing in the failing direction has to happen.

`server/src/anchor.ts` copies `giveUpAfter` + `within` rather than importing
them, following the convention and its stated reason: the reasons a wait failed
are written by us, locally, and never a library's message.

### The bytes: UTF-8 JSON, fixed key order, back-link, measured against 256

```
{"v":1,"seq":42,"hash":"<64 hex>","prev":"<64 hex>"}
```

Keys always in that order; `prev` omitted rather than null on the first anchor.
Measured exactly: **167 bytes** with a five-digit position and a predecessor,
**89** for the first anchor, and **169** if the record ever reaches seven
digits of entries. A test pins the first of those as a literal so the headroom
is a proven number and not an estimate. Nearly 90 bytes spare, and the builder
still refuses over-long bytes before any network call rather than letting
`DataBlob` decide.

*Alternatives considered:* raw binary (≈69 bytes, and unreadable — you cannot
point at an explorer and show anybody anything, which for this project is most
of the value); short keys, which no longer buy anything worth having now that
there is this much room. JSON with full keys wins because the anchor's audience
is a person looking at a transaction.

### No order reference, and nothing else that unlocks anything

The anchored bytes name no order. Two reasons, and the first is sufficient on
its own: **the hash already commits to it.** Every order reference the record
holds sits inside an entry, and every entry up to the anchored position is
covered by the anchored hash. Naming one in the clear adds nothing a reader
could not already check, and a reader who wants to know which order an anchor
followed can read the record at that position.

The second reason is why it would cost something. The order reference is also
what fetches the bought report from `/delivery/view` and `/delivery/download` —
`docs/handoff/obligations.md` records that as owed before production, with the
fifty bits of randomness in the reference as the only protection. A chain is
public and permanent: anchoring the reference would spend that protection
irrevocably, for a convenience. `trust-log` already refuses a payload carrying
an account address or a URL for the same kind of reason; this is that principle
applied to the one place in the project that writes to a public ledger.

So the anchor is the narrowest thing that does the job: a version, a position,
and two hashes.

### An anchor is indexed only after the round trip, and the index is never the evidence

The index line is written after finalisation **and** after the bytes have been
read back and found equal. So every line in `server/.anchors.jsonl` is an
anchor the chain confirmed, and the back-link in the next anchor's bytes can
point at a transaction that is known to exist and known to hold what we think
it holds.

The cost is that an anchor which never finalises leaves no trace but a line in
the server's output — the same trade `recording.ts` already makes, for the same
reason, and recorded in `obligations.md` in the same terms.

The index is a way of finding anchors, not evidence about them: whoever can
edit `.log.jsonl` can edit `.anchors.jsonl` beside it. Hence the standing is
always decided from bytes fetched from the node, never from the index alone.

### Discovery: a local index plus a back-chain on chain

Each anchor's bytes carry the previous anchor's transaction hash. The anchors
therefore form their own chain on the chain, and any single surviving
transaction hash — in the dev readout, in a commit message, in a screenshot,
written on paper — walks a reader back to the first anchor with nothing but a
node. Delete `.anchors.jsonl` and what is lost is the index, not the proof.

*Alternative considered:* querying a wallet-proxy `accTransactions` or CCDScan
GraphQL so anchors are recoverable from the address alone. That is the
strongest recovery story and it is also the only option here that depends on an
endpoint nobody has validated, with its own deadline, its own failure modes and
its own refusal reasons. Not in this change; the back-chain needs nothing new.

The honest limit, worth stating because it will be asked: if every copy of
every anchor transaction hash is lost, the anchors are still on chain but
finding them means scanning, which nothing here does.

### The standing has four outcomes, and `GET /log` answers it

- `none` — nothing indexed.
- `anchored` — the chain's bytes were read, and the record's entry at that
  position carries that hash. Carries the position, the transaction and how
  many entries sit beyond it.
- `contradicted` — the chain's bytes and the record disagree, or the record has
  no entry at that position. The loud one, and the first thing in this project
  that can say a record was rewritten.
- `unconfirmed` — there is an index line but the node could not be asked within
  the deadline. Carries a reason and has nowhere to put a position or hash, so
  it cannot be read as evidence.

Only the **latest** indexed anchor is checked. Given an intact chain verdict,
the hash at position *N* covers every entry up to *N* transitively, so the
latest anchor already yields the longest proven prefix; checking earlier
anchors would add cost and no claim. The standing is therefore always read
beside the verdict, which is why it rides in the same answer.

`GET /log` grows an `anchor` field rather than gaining a sibling route. The
existing route already answers entries and verdict together and never entries
alone, for the stated reason that a reader must not be shown entries without
being told whether they hold together; a standing is the same argument one step
further. The cost is one node call per log read, under its own deadline,
degrading to `unconfirmed` — acceptable next to a route that already re-reads
and re-verifies the whole file every time.

`POST /anchor` is the on-demand write. POST because it signs and submits;
body must be empty and a body carrying any field is rejected rather than
ignored, following `readVerifyRequest` and its siblings.

### The anchor is not an entry

Recording an anchor would append an entry, which would move the head that
anchor had just pinned, leaving the record permanently one entry ahead of its
own evidence and the standing permanently reporting a tail of at least one.
Worse, the next anchor would pin the entry describing the previous anchor, and
the record would accumulate entries that are about itself rather than about
work the server did. So anchoring writes to `.anchors.jsonl` only, and nothing
in the entry vocabulary changes.

### Where the automatic anchor fires

After `/pay` has written its answer and `recorder?.note(paymentRecorded(…))`
has been called, and only when the payment settled — `http.ts:409` is the
seam. Fire-and-forget, non-blocking, failures to `console.error`, exactly as
`Recorder.note` behaves and for the same reason: the payment must never wait
on, or fail because of, something written down after it.

This leaves the `delivery … served` entry — written later, when the report is
actually fetched — outside the automatic anchor, permanently. That is not a
defect to work around; it is why the on-demand control exists, and the
standing's count of entries beyond the anchor says so out loud on every read.

### One new setting

`CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`, optional, default 60000 — the same number
`FACILITATOR_FINALIZATION_TIMEOUT_MS` uses, for the same wait, and the research
observed 7.4 s in practice. Added by the four-edit pattern in
`server/src/config.ts` (field, default, read, then **both** the
problem-collecting loop and the narrowing chain), plus `.env.example` under a
new banner and `docs/handoff/concordium.md`.

No on/off switch. The facilitator settings are already required, so a server
that can start can anchor, and a switch would be a second code path to probe
for no behaviour the specs ask for.

## Risks / Trade-offs

- **Every anchor spends real CCD from the facilitator** → one transaction per
  paid order plus one per press. The live check is gated behind
  `VG_ALLOW_LIVE_PAYMENT`; everything else runs against a stand-in node seam.
  A drained facilitator fails anchors and, separately, fails payments — which
  is already true today and already visible on `/status`.
- **A nonce race with an x402 settlement** → one queue over everything that
  account signs, held for submission only. This is the one change here that
  touches the payment path, so the existing payment tests passing unchanged is
  part of the evidence, not an afterthought.
- **The queue is a new way for a payment to be slow** → it is held for
  submission and released before any wait on the chain, so the worst case is
  one submission behind an anchor. Probed in the failing direction rather than
  argued: a test that starts an anchor and a settlement together.
- **167 of 256 bytes used** → a test pins it as a literal; `v` exists so the
  shape can change; over-long bytes are refused before submission.
- **A stand-in node and a real one can disagree about what decides a standing**
  → the by-hand browser step at the end is where that gets caught, per
  `CLAUDE.md`, and the live check reads bytes back from the real testnet.
- **An anchor that never finalises is invisible except in the server's output**
  → the same accepted trade as a recording that failed, named in
  `obligations.md` rather than discovered.
- **`contradicted` is a serious accusation to compute** → it is decided by one
  pure function with no I/O, probed in the failing direction, including the
  rehashed-suffix case that `log-chain.test.ts:292` keeps as the reason this
  change exists.

## Migration Plan

Nothing to migrate. No entry changes, no file moves, and a record with no
anchors reads exactly as it does today with a standing of `none`.
`.anchors.jsonl` joins `.log.jsonl*` in `.gitignore`. Rolling back is removing
the anchor modules and the `anchor` field; the anchors already on chain stay
there, harmlessly.

## Open Questions

- Whether the server should also anchor on a timer, or at shutdown, so a tail
  of entries is never left unanchored for long. Deferrable: it changes no spec
  here and adds a caller, not a mechanism.
- Whether a later change walks the back-chain for the reader rather than
  leaving it a by-hand check. It needs the portable-verifier question answered
  first, which is explicitly deferred in `docs/handoff/obligations.md`.
