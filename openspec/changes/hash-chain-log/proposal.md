# Proposal

## Why

Everything the game decides is already announced, and already proven to be
plain data, and nothing keeps it. The runtime tells any subscriber about every
accepted event, rejection, refusal and state change
(`web/src/game/round-runtime.ts:131-142`); the fifteen events carry a
compile-time proof that they survive JSON
(`web/src/game/event.ts:202-210`); a whole round has been played by hand and
ended in a real report. Reload the page and all of it is gone.

So the game can say what happened and cannot show that what it says has not
changed since. That is the gap this change closes, and it is the gap the whole
product rests on: a game whose point is making agents trustworthy has, so far,
asked to be taken at its word.

A hash-chained log is the smallest thing that fixes it. Each entry carries the
hash of the one before, so editing or removing any entry breaks every link
after it, and a reader with nothing but the file can say where. No new game
vocabulary is needed — the log subscribes as a listener, exactly as
`docs/handoff/next.md` says.

## This is the first of two changes

This change builds the chain and makes it readable and provably breakable. It
anchors nothing. A file on disk proves internal consistency only: whoever can
edit one entry can rehash the rest and present an intact chain that is not the
one that was written.

`log-anchor` follows and closes that, by writing the latest hash to Concordium
with `register-data` together with the order reference, so the file has to agree
with something its holder cannot rewrite. Splitting it this way keeps each
change about the size the working rules ask for, and keeps the chain's shape
settled before anything on a chain depends on it.

## The deferred question, now decided

`docs/handoff/obligations.md` carried one deferred question into this change:
**whether the log records the individual verification checks, or only
passed/failed.** It is decided here — **the checks are recorded, as their own
entry in the same chain** — and `design.md` carries the reasoning. In short:

- The `verification-finished` event carries only `passed | failed` and must
  keep doing so. `openspec/specs/game-events/spec.md` requires it to state no
  role, and `web/src/game/round-runtime.ts:54` holds the line that runtime side
  state never becomes a sixteenth event.
- The checks are nonetheless the only thing that makes a logged verdict worth
  anything. "Verification passed", alone, is an assertion with nothing behind
  it, and a trust trail made of unbacked assertions is not one.
- Withholding them protects nothing. `POST /verify` already returns every
  check and issue to the browser (`server/src/http.ts:355`), and the server
  already strips the registry's `expected`/`actual` hashes
  (`server/src/badge-check.ts:101-118`).

So the event stays untouched and the chain gains a second payload kind.

## What Changes

- **The server keeps a hash-chained log.** One append-only file, one JSON
  object per line, modelled on the payment ledger — which was written dull on
  purpose, against the day "the log change may want to read the same file"
  (`server/src/ledger.ts:16-18`). Each entry holds its place in the chain, the
  previous entry's hash, a payload, and its own hash.
- **The chain is the server's to assign, never the browser's.** The browser
  hands over a payload and nothing else. Sequence number, previous hash and
  hash are computed server-side, so no caller can choose where in the chain its
  entry lands or what it claims to follow.
- **The chain hashes payloads it does not interpret.** The server checks that a
  payload is JSON, names a kind it knows, and is within a size bound. It does
  not re-derive the game's fifteen event types, because the fifteen live in the
  game layer and the server is not the game.
- **A verification's checks are recorded as their own entry.** Payload kind
  `finding`, carrying the agent, the round, and each check's name and whether
  it passed — or the reason, when the check could not be run. It states no
  role, and no rule reads it, so `VerificationFindings` stays what it is today:
  not game state and not an event.
- **Verification finds the first broken link.** A pure function over a list of
  entries answers intact, or names the earliest entry where the chain fails and
  which way it fails — a rehash that does not match, a link that does not point
  at the entry before it, or a gap where an entry was removed.
- **The log refuses anything that looks like an address, a URL or a key.** The
  rule that the log holds no machine addresses and no secrets becomes a guard
  that rejects, rather than a property nobody checks. Events carry no URLs by
  design already (`web/src/game/round-runtime.ts:97-123`); this makes a
  regression loud instead of silent.
- **The harness shows the log and its verdict,** and the tamper demo is run by
  hand against the real file.

## Capabilities

### New Capabilities

- `trust-log`: the chain itself — what is recorded, that each entry carries the
  hash of the one before, that the checks behind a verdict are recorded without
  stating a role, that verification names the first broken link, and that
  nothing else goes in. It is genuinely new; no existing capability is about
  keeping a record, and spreading these requirements across `server-runtime`
  and `round-runtime` would hide the one guarantee that matters behind the two
  processes that happen to implement it.

### Modified Capabilities

- `server-runtime`: that the server keeps the log, that it and not its caller
  assigns an entry's place in the chain, that a payload naming no known kind or
  carrying an address is refused, and that the log can be read together with
  its verdict.
- `shared-types`: that the log's entry and payload vocabulary lives in the one
  place both processes can see, since the browser composes payloads and the
  server chains them.
- `dev-round-page`: that the harness shows the entries recorded for the round
  and whether the chain is intact, naming the first broken link when it is not.

### Deliberately not modified

- `game-events` — **the fifteen stay fifteen.** Recording the checks was the
  one thing that might have required a sixteenth event or a wider
  `VerificationFinished`, and the decision above avoids both. No event changes
  shape, so the pure rules and their recordability proofs are untouched.
- `round-runtime` — the log needs no new vocabulary. `subscribe` already
  announces everything, findings are already readable, and a listener that
  throws already cannot break a round
  (`web/src/services/round-runtime.ts:114-123`).
- `agent-verification` — it already requires results to be plain recordable
  data carrying their individual checks, explicitly so they can be written to
  the log. This change is the first thing to take it up on that; the
  requirement needed no change to allow it.
- `payment`, `x402-payment`, `delivery` — a payment and a delivery are already
  recorded as events, so they reach the log through the same door as everything
  else and nothing about them changes.

### Recorded assumptions

- **Accepted events and findings only.** Rejections and refusals are announced
  and are not recorded. The chain is a record of what happened in the game, and
  a rejected event is precisely a thing that did not happen. Recording attempts
  is a defensible different log with a different purpose; it is noted in
  `design.md` as an open question rather than smuggled in here.
- **One chain, never reset.** Entries accumulate across rounds, reloads and
  restarts, like the ledger. A round restart appends; it does not start a
  second chain. `log-anchor` needs one latest hash, not one per round.
- **The checks, not the issues.** A finding carries each check's name and
  whether it passed, and the reason when no verdict was reached. The registry's
  free-text `issues` are left out to keep the chain's vocabulary small; they add
  prose, not evidence, and can be added later without changing the chain.

## Impact

- **Shared types:** a log entry, a payload union of `event` and `finding`, and
  a verdict, in `packages/shared-types/src/`, with the recordability proof the
  package already requires of its types.
- **Server:** two new flat modules — the pure chain (canonical bytes, hashing,
  verification) and the log file itself — plus two routes in
  `server/src/http.ts` and construction in `server/src/index.ts`. The log's
  path is derived from the module's own location, as the ledger's is, because a
  cwd-relative path once wrote the live ledger into `server/server/`.
- **Browser:** a recorder in `web/src/services` that subscribes to the runtime
  and posts payloads. It is attached where the runtime is built, so the dev
  harness gets it through `round-session.ts` and nothing in `web/src/dev` has to
  import `services`, which lint forbids
  (`eslint.config.mjs:124-145`).
- **Harness:** a log readout and a verdict line on the dev page, fed by a
  reader handed in beside the runtime, the way the page already receives
  everything.
- **Settings:** none. No new address, no new key, no new port.
- **Lint:** none. `server/src` has no layer graph, and the browser half sits in
  `services`, the only non-`dev` layer that may import both `game` and
  `shared-types`.
- **Not in scope, and not guessed:** any anchor on Concordium, which is
  `log-anchor`; any player-facing view of the log, since UI specs do not exist
  and layout is never invented; any change to what an event carries.
