# Design

## Context

See `proposal.md` — Why, and "The record is written by whoever witnessed it".

Three facts already in the tree decide most of what follows. The server does
the verification itself and holds the full result, checks included, which it
already hands to the browser (`server/src/http.ts:355`):

```ts
writeJson(response, 200, await badges.check(read.claimedToken));
```

The result carries its individual checks, and the comment on the game's proof
of its recordability already names where they were headed
(`web/src/game/verification.ts:48`):

```ts
/** Compile-time proof that a verification result survives the log's JSON round trip. */
export type VerificationResultIsRecordable = AssertRecordable<VerificationResult>;
```

And the ledger that the log sits beside was written plainly on purpose, against
this change arriving (`server/src/ledger.ts:16-18`): "dull on purpose: the log
change may want to read the same file".

## Goals / Non-Goals

**Goals:**

- The server writing down what it witnessed, at the moment it witnessed it,
  with the checks behind every verdict.
- A chain where each entry carries the hash of the one before and its own
  provenance, both inside the hashed bytes.
- A pure verification that names the **first** place the chain fails, and tells
  an edited entry from a removed one.
- Appends that cannot fork the chain under concurrent requests.
- Nothing in the log but the server's own plain data — no addresses, no URLs,
  no keys, no delivery references, enforced rather than hoped for.
- A readout somebody can look at, and a tamper somebody can perform by hand and
  watch be caught.

**Non-Goals:**

- The append route and the browser recorder. `browser-reported-log`.
- Any anchor on Concordium. `log-anchor`.
- Any player-facing UI. The readout is the dev harness, which is dev-only and
  tree-shaken out of production (`web/src/main.ts:11-16`).
- Recording rejections and refusals; see Open Questions.
- Any change to what an event carries, or to the rules that decide one.
- Multi-writer, multi-machine or signed logs. One process, one file.

## Decisions

### The server records its own work, and nothing relays it

The first draft had the browser subscribe to the runtime and post every
accepted event. It would have worked, and it would have made the log's most
important entries hearsay: the browser's account of a verification the server
performed, chained as though the chain made it true.

A hash chain protects a record from later editing. It says nothing about
whether the record was right when written. So the only entries worth chaining
are ones written by the party that saw the thing, which for verification,
payment and delivery is the server — it did the work and already holds the
answer first-hand.

The browser still sees things the server cannot: the player picking an agent,
sending one away, ending a round. Those are `browser-reported-log`'s, and they
will be marked as reported rather than observed, because that is what they are.

_Alternative considered:_ one writer, the browser, for uniformity — a single
code path and a single payload vocabulary. Rejected because uniformity is worth
nothing here and provenance is worth everything.

### The source is hashed, and provenance is the server's to assign

`source` sits in the entry's hashed bytes, not beside them. Provenance that can
be edited without breaking a link is not provenance.

In this change every entry is `server-observed` and the server is the only
writer, so there is nothing to forge yet. The guard that matters arrives with
the append route: a caller will hand over a payload and the server will stamp
the source, and a request that tries to name its own source will be refused
rather than have the field ignored. The type names both values now so that
change adds a writer instead of widening a type, and a test here asserts that
nothing in this change writes the second value.

### Failing to record does not change the answer

If the log cannot be written, `/verify` still answers, the payment still
settles, the delivery is still served. The alternative — refusing to do the
work because it could not be written down — would make the log a single point
of failure in front of a payment, which is a far worse trade than a gap in a
record.

The honest cost, and it is a real one: a verification that answered and was not
recorded leaves no trace, and the chain cannot show the gap, because the server
assigns positions and the remaining entries stay contiguous. There is no hole
to find.

Two things keep that from being silent. The write failure is reported in the
server's own output, which is the one place a startup or outage already speaks
up. And it is named in `docs/handoff/obligations.md` as the limit it is, rather
than left for somebody to discover by trusting a complete-looking chain.

_Alternative considered:_ recording first and doing the work second, so nothing
happens unrecorded. Rejected because it inverts the problem — the log would
then hold work that was never done, which is a worse lie than a missing entry,
and it cannot record an outcome that does not exist yet.

### Appends are serialised, because concurrency forks a chain

Each append reads the last entry to learn its position and previous hash. Two
appends that interleave between that read and the write both see the same last
entry, and both write an entry claiming position *n* with the same previous
hash. The chain forks, and verification would report a break at an entry that
nobody tampered with.

The first draft never had to think about this: one route appended, and a single
request handler is effectively serial. With the server writing at `/verify`,
`/pay` and the delivery paths, concurrent appends stop being hypothetical — a
payment settling while a verification answers is an ordinary afternoon.

So appends go through one queue inside the log module: each waits for the
previous to finish before reading the last entry. The queue is the log's own,
not the caller's concern, and it is probed by firing concurrent appends and
verifying the resulting chain.

_Alternative considered:_ keeping the last hash in memory instead of re-reading
it. Faster, and it makes the in-memory value authoritative over the file, which
is exactly backwards for a record whose point is that the file is the truth.

### The chain hashes payloads it validates but does not interpret

The server cannot type-check a `GameEvent` — the fifteen live in
`web/src/game/event.ts` and the server may not import `web`. With the writer
split that constraint almost disappears: the server now writes payloads it
defines itself, in its own terms, so it knows them exactly.

What remains is that `shared-types` **ships no JavaScript at all.** Its
`exports` names only `types`, there is no `main` and no build, which is what
makes "no logic here" true rather than merely asked for
(`packages/shared-types/README.md`). A runtime list of payload kinds is
JavaScript, so it cannot live beside the types it enumerates. The server
declares it, and a compile-time assertion keeps the list and the type in step.

### A verification entry carries the token, not the round or the agent

The server does not know the round. `/verify` receives a claimed token
(`PaymentRequest`-style, `claimedToken`), not an `agentId` and not a round
number — and it should not, because the round is the game's bookkeeping and the
server is not the game.

So a server-observed verification entry is identified by the claimed token, and
a payment or delivery entry by the order reference, because those are what the
server actually holds. The consequence is that this change's log is a faithful
record of the server's work and **not yet a narrative of a round**: nothing in
it says which pick preceded which verification.

Stitching the two halves into one story is `browser-reported-log`'s problem,
and it is a real one rather than a detail — it has to decide what, if anything,
ties a browser-reported pick to the server-observed verification that followed.
Naming it here so that change inherits a question rather than a surprise.

### A delivery entry names the order and the form, never the reference

`docs/handoff/obligations.md` records that the delivery reference is the order
reference today and **must become unguessable before the server faces anyone
but one local player**. Whoever can name it can fetch the report.

Logging it today would be harmless, because it is the order reference and that
is in the entry anyway. It would also quietly plant a secret in the log for the
change that turns it into one — and a log is the worst place to discover a
value has become a capability token, because the entries are append-only and
the old ones cannot be taken back.

So the entry carries the order and which form was served. Nothing is lost: the
order is the identity today, and when the reference becomes unguessable the log
will already not be holding it.

### Canonical bytes are sorted-key JSON

Hashing JSON needs one serialisation, or an entry rehashes differently from how
it was written for no reason but key order. The chain hashes `JSON.stringify`
over a recursively key-sorted copy of the entry's position, previous hash,
source and payload — arrays keep their order, objects are sorted by key, and
the entry's own hash is excluded because it is the output.

Written as its own pure function with its own tests, because every guarantee
here rests on it and a bug would be invisible until a tamper went uncaught.

_Alternative considered:_ hashing the stored line verbatim. Simpler, and it
makes a verdict depend on the file's exact bytes — reformat the file and an
untampered chain reads as broken. A verdict that cannot survive a trailing
newline is not a useful one.

### A removal and a reorder are the same answer, and saying so is the honest one

**Discovered while building §2, and not anticipated by this plan.** The plan
assumed verification could tell a deleted entry from two swapped ones — a gap
against a link pointing elsewhere — and a scenario was written claiming it.
It cannot, and the reason is a consequence of a decision made earlier in this
same design: `seq` is inside the hashed bytes.

Because the position is hashed, an entry cannot be renumbered without breaking
its own hash. So at the first break a removal and a swap present identical
evidence: an entry whose own hash is perfectly sound, sitting in a place that
is not its own. Distinguishing them means reading ahead to see whether the
missing number turns up later — which is reporting something other than the
first break, and the first break is the thing worth reporting.

So both are `position-missing`, the position named is where the chain stopped
running in order, and the spec scenario was corrected rather than the
implementation bent to satisfy it. `link-points-elsewhere` keeps a narrower and
still real job: the positions run correctly and a link points at the wrong
entry, which is what a grafted or re-pointed entry looks like once somebody has
remembered to rehash it.

The order the checks run in is fixed and documented at `verifyChain`, so
breaking two things at once always names the same problem — the same discipline
`web/src/game/round-state.ts:256` already applies to the game's rules.

### The address guard allows a transaction and refuses an account

"No machine addresses or secrets in the log" becomes a check that refuses: a
payload whose serialised form contains a URL scheme, or a string shaped like a
Concordium account address, is rejected and not appended.

The distinction the guard has to get right is that a **transaction hash is
logged and an account address is not.** A transaction is a public pointer to
something that happened and is the single most useful thing in a payment entry;
an account address is a machine identity and has no business in a game's record.
They are different shapes — 64 hex characters against base58 — so the guard can
tell them apart, and a test holds it to that in both directions.

A refusal names the kind of thing found and never the value, as the config
refusal already does (`server/src/startup.ts`).

### The tamper demo is by hand, because a demo-only route is forbidden

A `POST /log/tamper` would make the demo one click. It is also exactly what
`openspec/config.yaml` rules out — "no demo-only screens or code paths" — and
it would ship code that corrupts the log.

So the demo is the real thing: stop the server, edit one entry in `.log.jsonl`,
restart, refresh the harness, read the verdict naming that entry. Nothing in
the product exists to enable it, which is the point — the chain is checkable by
anyone holding the file.

Every tamper shape is also probed in tests, in the failing direction: an edited
payload, a removed entry, two entries swapped, a re-pointed previous hash, a
forged source, and a rehashed suffix.

## Risks / Trade-offs

- **What this change cannot prove.** A hash chain in a file that one party can
  rewrite proves only that the file is internally consistent. Anyone able to
  edit an entry can rehash every entry after it and present an intact chain
  that is not the one that was written; the readout will say "intact" and be
  wrong. This is not a defect to fix here — it is precisely what `log-anchor`
  closes. Until then an intact verdict means "no careless tampering", never
  "untampered", and the readout says so where somebody will read it.
- **A gap cannot be seen.** Covered above under "Failing to record does not
  change the answer". The one hole the chain genuinely cannot cover.
- **The log grows without bound.** One line per verification, payment and
  delivery, forever. Years from mattering for one local player, and every
  remedy — rotation, pruning, compaction — is in tension with an append-only
  chain and wants the anchor decided first. Recorded, not solved.
- **Verifying re-reads the whole file.** The readout verifies on every read.
  Fine at this size, and the obvious thing to make incremental later; doing it
  now would mean caching a verdict, which is a thing that can be stale and
  wrong in the one place staleness must not happen.
- **Serialised appends add latency to a payment.** An append waits for the one
  before it. The work it waits behind is a file write, so this is microseconds
  against a chain transaction, and the alternative is a forked chain.
- **The log is not yet a narrative.** Named above: it records the server's work
  faithfully and cannot yet say which pick preceded which verification.
  `browser-reported-log` inherits that.

## Migration Plan

Nothing to migrate. No stored data changes shape and no existing file is read
or rewritten; the log is a new file that does not exist until the first entry is
appended. An absent log is an empty chain and a valid one, so a server started
on an old working tree behaves as it does today until something is recorded.

`.log.jsonl` joins `.payments.jsonl` and `.reports/` in `.gitignore` — it is
local, it is a record of one machine's play, and it is never committed.

## Open Questions

None blocking.

Three things are left open deliberately rather than decided here:

- **Whether rejections and refusals get recorded,** and whether that is this
  chain or another. Both are announced, and both are useful for a different
  purpose — showing a player why something was turned down, or showing that the
  rules were applied rather than claimed. Out of this change's brief, and
  adding it would widen the vocabulary before the anchor has pinned the first
  half down.
- **What ties the two halves into one story,** given that server-observed
  entries carry tokens and orders while browser-reported ones carry rounds and
  agents. `browser-reported-log` has to answer it.
- **What a reader outside this repo needs in order to verify a chain.** The
  verification is a function in `server/src`, which is right for today and
  wrong for a third party. The anchor change is what makes the question real;
  until a hash is on chain there is nobody to verify for.
