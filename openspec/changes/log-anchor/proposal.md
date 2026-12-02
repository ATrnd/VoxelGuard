# Proposal

## Why

The record proves only that it is consistent with itself. Anybody who can edit
one entry can rehash every entry after it and present a chain that reads
intact — kept as a passing test in `server/src/log-chain.test.ts` so the limit
is recorded rather than discovered, and stated in `docs/handoff/obligations.md`
as the one gap in what has been proven. Until the record's latest hash is
somewhere its holder cannot rewrite, an intact verdict means "nothing careless
has happened to this file" and never "this is the record that was written".

Writing that hash to Concordium with a `register-data` transaction closes the
gap, and it is the right half to pin down first: the record holds only
`server-observed` entries today, so there is nothing in it that depends on
trusting the browser.

## What Changes

- The server writes the record's head — its latest position and hash — to
  Concordium in a `register-data` transaction, signed by the facilitator
  account that already holds the fee-paying key and already holds CCD.
- An anchor is written **after each paid order**, fire-and-forget once the
  `/pay` answer has gone out, and **on demand** from the dev page. The
  on-demand one is what pins the tail: a paid order's `delivery … served`
  entry is written later than the automatic anchor, so after-each-order alone
  always leaves the newest entries unanchored.
- The anchored bytes are UTF-8 JSON, under the 256-byte `register-data` cap:
  a version, the position, the hash at that position, the order reference when
  there is one, and **the previous anchor's transaction hash**. The back-link
  makes the anchors a chain of their own on chain.
- The server keeps an index of its anchors beside the record, one line per
  anchor, written only once that anchor has finalised and its bytes have been
  read back from the chain and found to match. An anchor in the index is
  therefore always one the chain confirmed.
- Reading the record answers a fourth thing beside its entries and its
  verdict: the anchor's **standing** — nothing anchored, anchored and
  confirmed against the chain, **contradicted** by the chain, or unconfirmed
  because the node could not be asked. Contradicted is the loud one: it is the
  first thing in this project that can say a record was rewritten.
- The anchor is **not** recorded as a log entry. An entry about the anchor
  would move the head the anchor had just pinned.
- The dev page shows the standing and the latest anchor's transaction, and
  offers a control that anchors now.

**Not breaking.** No entry's shape, hash or position changes, the record is
still append-only, and a server with no anchors behaves exactly as it does
today — the standing simply says nothing is anchored.

## Capabilities

### New Capabilities

- `trust-anchor`: the record's head written to Concordium where its holder
  cannot rewrite it; what the anchored bytes carry, how anchors link to one
  another on chain, how they are found again, and what a reader may and may
  not conclude from one.

### Modified Capabilities

- `trust-log`: the record SHALL be able to answer its head — the position and
  hash of its latest entry — without the whole record being read, because that
  is what gets anchored, and because an anchor must be able to name a position
  the record has since grown past.
- `server-runtime`: the server SHALL anchor after a paid order without the
  payment ever waiting on it, SHALL offer a request that anchors on demand,
  SHALL answer the anchor's standing together with the log it already answers,
  and SHALL require a setting for how long it waits for an anchor to finalise.
- `dev-round-page`: the harness SHALL show the anchor's standing beside the
  log's verdict, name the latest anchor's transaction, and offer a control
  that anchors the record now.
- `shared-types`: the shapes of an anchor, of the bytes it carries and of the
  standing SHALL be defined once in the shared vocabulary, because the server
  writes them and the harness reads them.

## Impact

- **New, in the server**: the anchor writer (signing, submitting, reading back,
  under its own deadline), the anchor index, and the pure check that decides a
  standing from a record, an index line and the bytes the chain holds.
- **Touched**: `server/src/log.ts` (a head), `server/src/http.ts` (the `/log`
  answer grows a field; one new request), `server/src/config.ts` and
  `.env.example` (one timeout setting), `server/src/paying.ts` or its caller
  (the after-payment anchor), `packages/shared-types`,
  `web/src/services`, `web/src/dev`.
- **Not touched**: `server/src/chain.ts`, which states that it neither sends
  nor signs anything and stays that way; `server/src/log-chain.ts`, whose
  hashing is unchanged; every existing entry shape.
- **Dependencies**: `@concordium/web-sdk`, already a server dependency at
  12.1.0. The register-data path was proved live in the research folder —
  `Transaction.registerData` with a `DataBlob`, signed with
  `buildBasicAccountSigner`, read back with `getBlockItemStatus` — and that
  proof waits for nothing and polls unbounded in two of its three callers, so
  the deadline here is ours to add.
- **It spends real CCD.** Each anchor is a transaction and costs the
  facilitator a fee. The live check is gated behind `VG_ALLOW_LIVE_PAYMENT`
  like every other case that spends.
- **It publishes the order reference.** The reference is also what unlocks the
  bought report from `/delivery/view`, so anchoring it puts that value on a
  public chain. Nothing is reachable today — the server listens on loopback
  only — but this makes the capability-token fix already owed in
  `docs/handoff/obligations.md` an anchor concern too, and this change records
  it there rather than leaving it to be noticed.
