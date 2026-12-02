# Proposal

## Why

The game can say what happened and cannot show that what it says has not
changed since. The runtime announces every accepted event, rejection, refusal
and state change (`web/src/game/round-runtime.ts:131-142`), the fifteen events
carry a compile-time proof that they survive JSON
(`web/src/game/event.ts:202-210`), and a whole round has been played by hand
ending in a real report. Reload the page and all of it is gone.

That is the gap the whole product rests on. A game whose point is making agents
trustworthy has so far asked to be taken at its word.

A hash-chained log is the smallest thing that fixes it. Each entry carries the
hash of the one before, so editing or removing any entry breaks every link
after it, and a reader holding nothing but the file can say where.

## The record is written by whoever witnessed it

The first draft of this plan had the browser report everything: it subscribed to
the runtime and posted each accepted event to the server, which chained it.

That is the wrong shape, and it is worth saying why plainly, because the whole
value of the exercise turns on it. **A record relayed by the party it is about
is not evidence.** The browser telling the server "a verification passed" is a
claim; the server has already done the verification itself and knows the answer
first-hand. Writing down the browser's version of the server's own work means
the log's most load-bearing entries are hearsay, and the chain would then be
protecting a claim rather than an observation.

So the writers split along what each party can actually see:

- **The server writes its own entries, at the moment it does the work** — each
  verification result with its checks as it answers, each payment as it ends,
  each delivery as it is kept, served or refused. Nothing is relayed and nothing
  is taken on trust.
- **The browser reports only what the server cannot see** — the player's own
  actions, which happen in the browser and leave no trace on the server.
- **Every entry records which of the two it is**, `server-observed` or
  `browser-reported`, inside the hashed bytes, so provenance cannot be edited
  and a reader can weigh an entry by where it came from.

## This is the first of three changes

This change is **the server's half**: the chain, the file, and the server
writing down everything it witnesses. Every entry it produces is
`server-observed`. There is no route by which anything else can add to the log,
and no browser recorder.

That ordering is deliberate rather than convenient. The server-observed half
needs no trust in the browser at all, so it is the half that carries weight, and
shipping it first means the log is never better-looking than it is honest. It
also means the one place an outside caller can put something into the chain —
the append route — arrives in its own change where its guards get full
attention instead of being added alongside three server write sites.

`browser-reported-log` follows: the append route that stamps the source and
refuses a caller that tries to claim one, the player-action payloads, the
recorder, and the readout showing both sources. `log-anchor` follows that,
putting the latest hash on Concordium with `register-data` together with the
order reference, which is what makes an intact verdict mean more than
internally consistent.

## The deferred question, now decided

`docs/handoff/obligations.md` carried one deferred question into this change:
**whether the log records the individual verification checks, or only
passed/failed.** It is decided here — **the checks are recorded** — and the
new writer split makes the answer cleaner than it would have been.

- A logged `passed` with nothing behind it cannot be told apart from an
  invented one. The checks are what make a recorded verdict worth anything, and
  a trust trail of unbacked assertions is not one.
- Nothing is added to any event. The server writes the verification entry
  itself, in its own terms, so `VerificationFinished` keeps carrying only
  `passed | failed` as `openspec/specs/game-events/spec.md` requires, and
  "the fifteen stay fifteen" (`web/src/game/round-runtime.ts:54`) is untouched.
  The question that looked like it needed a sixteenth event turns out not to.
- Withholding the checks protects nothing. `POST /verify` already returns every
  check and issue to the browser (`server/src/http.ts:355`), and the server
  already strips the registry's `expected`/`actual` hashes
  (`server/src/badge-check.ts:101-118`).
- No entry states a role. A role is a conclusion; the checks are the evidence.

## What Changes

- **The server keeps a hash-chained log.** One append-only file, one JSON
  object per line, modelled on the payment ledger — which was written dull on
  purpose, against the day "the log change may want to read the same file"
  (`server/src/ledger.ts:16-18`). Each entry holds its position, the previous
  entry's hash, its source, a payload, and its own hash.
- **The source is inside the hashed bytes.** Provenance that could be edited
  without breaking the chain would be worthless, so `source` is hashed with
  everything else.
- **The server writes what it witnesses, as it witnesses it.** A verification
  entry when `/verify` answers, carrying the claimed token, the outcome and
  each check's name and whether it passed — or the reason, when no verdict was
  reached. A payment entry when a payment ends. A delivery entry when a report
  is kept, served or refused.
- **Appends are serialised.** Four code paths now append where the first draft
  had one, and Node serves requests concurrently. Two appends that both read
  the same last entry would produce two entries claiming the same position and
  the same previous hash, and the chain would fork silently. The log takes one
  writer at a time.
- **Verification finds the first broken link.** A pure function over a list of
  entries answers intact, or names the earliest entry where the chain fails and
  which way it fails — contents that do not match their hash, a link pointing
  at the wrong entry, a gap where an entry was removed, or a first entry that
  is not anchored.
- **The log refuses anything shaped like an address or a URL,** so "no machine
  addresses and no secrets in the log" is a guard that rejects rather than a
  property nobody checks. A transaction hash is deliberately allowed through; a
  payee or payer address is not.
- **The harness shows the log and its verdict,** and the tamper demo is run by
  hand against the real file.

## Capabilities

### New Capabilities

- `trust-log`: the record itself — that the server writes down what it
  witnesses as it witnesses it, that every entry carries its source and the
  hash of the entry before it, that the checks behind a verdict are recorded
  without stating a role, that verification names the first broken link, and
  that nothing else goes in. No existing capability is about keeping a record,
  and splitting these requirements across `server-runtime` and `payment` would
  hide the one guarantee that matters behind the routes that happen to produce
  it.

### Modified Capabilities

- `server-runtime`: that the server keeps the log, that it records each
  verification, payment and delivery as it happens, that failing to record
  never changes the answer it gives, that appends are serialised, and that the
  log can be read together with its verdict.
- `shared-types`: that the log's entry, source, payload and verdict vocabulary
  lives in the one place both processes can see — needed now because the
  harness reads the log, and needed again by `browser-reported-log`.
- `dev-round-page`: that the harness shows the entries, each with its source,
  and whether the chain is intact, naming the first broken link when it is not.

### Deliberately not modified

- `game-events` — **the fifteen stay fifteen.** Recording the checks was the
  one thing that might have forced a sixteenth event or a wider
  `VerificationFinished`. The writer split removes the pressure entirely: the
  server records its own work in its own terms and no event changes shape, so
  the pure rules and their recordability proofs are untouched.
- `round-runtime` — nothing subscribes to the runtime in this change. The
  recorder is `browser-reported-log`'s, and even there the runtime needs no new
  vocabulary.
- `agent-verification` — it already requires results to be plain recordable
  data carrying their individual checks, explicitly so they can be written to
  the log. This change is the first thing to take it up on that; the
  requirement needed no change to allow it.
- `payment`, `x402-payment`, `delivery` — what a payment or a delivery *is*
  does not change. The server writes an entry beside work it already does, and
  no outcome, answer or shape moves.

### Recorded assumptions

- **One chain, never reset.** Entries accumulate across rounds, reloads and
  restarts, like the ledger. `log-anchor` needs one latest hash, not one per
  round, and a chain that resets is a chain an editor can reset.
- **The checks, not the issues.** A verification entry carries each check's
  name and whether it passed, and the reason when no verdict was reached. The
  registry's free-text `issues` are left out to keep the chain's vocabulary
  small; they add prose, not evidence, and can be added later without changing
  the chain.
- **A delivery entry names the order and the form, never the delivery
  reference.** `docs/handoff/obligations.md` records that the delivery
  reference must become unguessable before the server faces anyone but one
  local player. Logging it today would be harmless and would plant a secret in
  the log for the change that makes it one.
- **`browser-reported` is declared and has no writer.** The source type names
  both values from the start, so the next change adds a writer rather than
  widening a type, and a test asserts nothing here writes the second value.

## Impact

- **Shared types:** a new `trust-log.ts` — the entry, the source, the three
  server payload kinds, the verdict and its problems, and the read view — with
  a compile-time recordability proof. The package ships no JavaScript, so the
  list of payload kinds the server validates against cannot live there and is
  the server's.
- **Server:** two new flat modules, the pure chain and the log file, one new
  route, three new write sites beside work that already exists, and
  construction in `server/src/index.ts`. The log's path is derived from the
  module's own location, as the ledger's is, because a cwd-relative path once
  wrote the live ledger into `server/server/`.
- **Harness:** a log readout fed by a reader handed in beside the runtime, the
  way the page already receives everything.
- **Browser:** nothing in `web/src/services`. No recorder in this change.
- **Settings:** none. No new address, no new key, no new port.
- **Lint:** none. `server/src` has no layer graph, and the harness reads the
  log through a port rather than importing `services`, which lint forbids
  (`eslint.config.mjs:124-145`).
- **Not in scope, and not guessed:** the append route and the browser recorder,
  which are `browser-reported-log`; any anchor on Concordium, which is
  `log-anchor`; any player-facing view of the log, since UI specs do not exist
  and layout is never invented; any change to what an event carries.
