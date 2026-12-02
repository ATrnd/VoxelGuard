# Design

## Context

See `proposal.md` — Why. Three facts already in the tree decide most of this
design.

The runtime announces everything, in plain data, to listeners that cannot hurt
it (`web/src/game/round-runtime.ts:131-142`):

```ts
export type RuntimeNotice =
  | { readonly kind: 'event-accepted'; readonly event: GameEvent }
  | {
      readonly kind: 'event-rejected';
      readonly event: GameEvent;
      readonly reason: RejectionReason | OrderRejectionReason;
    }
  | { readonly kind: 'action-refused'; readonly refusal: RuntimeRefusal }
  | { readonly kind: 'state-changed' };
```

The checks exist, with per-check detail, and are deliberately parked pending
this change (`web/src/game/round-runtime.ts:85-88`):

> No rule reads it, and it is never recorded as an event — whether the
> hash-chained log keeps the checks is the log change's decision, not this
> one's.

And the event that a listener sees when a verification finishes carries none of
them (`web/src/game/event.ts:59-64`):

```ts
export type VerificationFinished = {
  readonly type: 'verification-finished';
  readonly round: number;
  readonly agentId: AgentId;
  readonly outcome: 'passed' | 'failed';
};
```

## Goals / Non-Goals

**Goals:**

- Every accepted event, recorded in the order it was accepted, in a chain where
  each entry carries the hash of the one before it.
- The checks behind a verdict recorded too, without putting them in an event
  and without stating a role.
- A pure verification that names the **first** place the chain fails, and
  distinguishes an edited entry from a removed one.
- A readout somebody can look at, and a tamper that somebody can perform by
  hand and watch be caught.
- Nothing in the log but the game's own plain data — no addresses, no URLs, no
  keys, enforced rather than hoped for.

**Non-Goals:**

- Any anchor on Concordium. The file proves internal consistency and nothing
  more; see "What this change cannot prove" below.
- Any player-facing UI. No layout, no visuals; the readout is the dev harness,
  which is dev-only and tree-shaken out of production
  (`web/src/main.ts:11-16`).
- Recording rejections and refusals; see Open Questions.
- Any change to what an event carries, or to the rules that decide one.
- Making the log survivable across machines, signable, or multi-writer. One
  local player, one writer, one file.

## Decisions

### A finding is its own entry, not a wider event

This is the deferred question, and the answer is both: the checks go in the
chain, and the event does not change.

Adding `checks` to `VerificationFinished` was the obvious move and is wrong
three times over. It contradicts `game-events`' requirement that the event
report only pass or fail; it breaks "the fifteen stay fifteen"
(`web/src/game/round-runtime.ts:54`), the standing rule that runtime side state
does not become a sixteenth event; and it drags the checks through the pure
rules, their recordability proofs and every event test, none of which have any
business seeing them.

Leaving them out entirely was the other obvious move and is also wrong, for one
reason that outweighs its tidiness: a logged `passed` with nothing behind it
cannot be distinguished from an invented one. The point of the exercise is that
assertions have something behind them.

So the chain takes two payload kinds. An `event` payload is a game event,
unchanged, byte for byte. A `finding` payload is the agent, the round, and each
check's name and whether it passed — or, when no verdict was reached, the
reason. `VerificationFindings` stays exactly what it is: not game state, not an
event, read by no rule.

_Alternative considered:_ keeping the checks in a second file beside the chain,
or in the entry but outside the hashed bytes. Rejected because unhashed
evidence is editable evidence, which is worse than no evidence — it looks like
proof and is not.

### The record states no agent's role, and the checks still give it away

A finding carries no `role` field. `VerificationResult` has one — `'legit' |
'villain' | 'stranger'` — and it stays out, because the role is the game's
secret and `game-events` keeps it out of the event stream for that reason.

The honest part: this is not airtight. `server/src/badge-check.ts:140-160`
derives the role from the checks in a fixed order, so a reader who knows that
code can tell a stranger (`on_chain_agent_found` false) from a villain (found,
badge invalid) from the check names alone. Omitting the field is not
concealment and should not be mistaken for it.

It is still right to omit it, for a reason that does not depend on secrecy: the
role is a conclusion, the checks are the evidence, and a record that keeps both
invites the two to disagree. Keep the evidence; let the role be re-derived.

And secrecy is not what is at stake here anyway. `POST /verify` already hands
every check and issue to the browser (`server/src/http.ts:355`), which strictly
re-validates them (`web/src/services/verification.ts:58-98`). The log holds
nothing the browser was not given first.

### The chain hashes payloads it does not interpret

The server cannot type-check a `GameEvent`. The fifteen live in
`web/src/game/event.ts`, the server may not import `web`, and moving them into
`shared-types` is a large change this one does not need.

That constraint pointed at the better architecture rather than a compromise.
Chaining is not comprehension. The server's job is to assign a sequence number,
carry the previous hash, hash the canonical bytes and append — none of which
requires knowing what a `delivery-collected` is. Understanding the payload is
the game's job, and the game already has compile-time proof its events are
recordable.

So the server validates only what it needs: the payload parses as JSON, names a
`kind` it knows, carries the few fields that kind requires, and is within a
size bound. It does not enumerate event types.

The cost, stated plainly: a browser that sent `{ kind: 'event', event: { type:
'not-a-real-event', round: 1 } }` would get it chained. For a server on
loopback answering one origin for one player this is the same trust the ledger
already extends to its caller, and the alternative is a second copy of the
fifteen that can drift from the first.

_Alternative considered:_ moving `GameEvent` into `shared-types` so both sides
validate against one definition. Not rejected on merit — it is probably right
eventually, and `shared-types` exists for exactly this. Rejected as scope: it
touches the game layer, the recordability proofs and every event import, which
is its own change and not this one.

### The server assigns the chain's shape; the browser hands over a payload

`POST` to the log takes a payload and nothing else. No sequence number, no
previous hash, no hash. All three are computed where the file is.

If a caller could name its own `prev`, it could graft an entry onto any point
in the chain; if it could name its own `seq`, it could leave a gap or claim a
place twice; if it could name its own hash, the hash would mean nothing. One
writer computing all three from the file's current last line is the only shape
in which the chain is worth hashing.

This also keeps `node:crypto` on the server. The browser never hashes anything,
which is one less place for the two sides to disagree about canonical bytes.

### Canonical bytes are sorted-key JSON

Hashing JSON needs one serialisation, or an entry rehashes differently from how
it was written for no reason but key order. The chain hashes
`JSON.stringify` over a recursively key-sorted copy of `{ seq, prev, payload }`
— arrays keep their order, objects are sorted by key, and the entry's own
`hash` is excluded because it is the output.

Written as its own pure function with its own tests, because every guarantee in
this change rests on it and a bug here would be invisible until a tamper went
uncaught.

_Alternative considered:_ hashing the stored line verbatim, so canonicalisation
is whatever was written. Simpler, and it makes verification depend on the file's
exact bytes — reformat the file and an untampered chain reads as broken. A
verdict that cannot survive a trailing newline is not a useful one.

### A finding is written when its event is accepted, not when findings change

A finding could be noticed two ways. `state-changed` fires when a finding
changes (`openspec/specs/round-runtime/spec.md:368`), but it carries no payload,
so a recorder would have to read `findings()` and diff it against what it has
already sent — state in the recorder, and a race about what it has seen.

Instead the recorder keys off the accepted event. When `verification-finished`
or `verification-unavailable` is accepted, the notice carries the `agentId`; the
recorder reads that agent's finding and posts it immediately after the event's
own entry. Deterministic, ordered, and the recorder holds nothing.

This depends on the finding being readable by the time the event is announced.
That ordering is asserted rather than assumed — §5.3 verifies it against the
real runtime, and if it does not hold the recorder posts the finding on the
next notice rather than inventing one.

### The log refuses an address, a URL or a key-shaped string

"No machine addresses or secrets in the log" is in the brief and is the sort of
rule that holds until the day it quietly does not. Events carry none today by
design — `web/src/game/round-runtime.ts:97-123` is explicit that resolved
loopback URLs must never enter an event, "because events are what the log
keeps" — but nothing checks.

So the log checks, and refuses: a payload whose serialised form contains a URL
scheme, or a string shaped like a Concordium account address, is rejected and
not appended. No event or check name contains either, so the guard costs
nothing today and turns a future regression into a refusal instead of a leak.

A refusal names the kind of thing found and never the value, following the rule
the config refusal already follows (`server/src/startup.ts`).

### The tamper demo is by hand, because a demo-only route is forbidden

A `POST /log/tamper` would make the demo one click. It is also exactly what
`openspec/config.yaml` rules out — "no demo-only screens or code paths" — and
it would put code that corrupts the log into the shipped server.

The demo is therefore the real thing: stop the server, edit one entry in
`.log.jsonl` in an editor, reload the harness, and read the verdict naming that
entry as the first broken link. Nothing in the product exists to enable it,
which is the point — the chain is checkable by anyone with the file, and the
demo proves it by being performed from outside.

Every tamper shape is also probed in tests, in the failing direction: an edited
payload, a removed entry, two entries swapped, a re-pointed `prev`, and a
rehashed suffix.

### The chain never resets

One file, appended forever, across rounds and reloads and restarts. A round
restart is not a new chain.

`log-anchor` wants one latest hash; per-round chains would mean per-round
anchors and a question about which one is current. And a chain that resets is a
chain an editor can reset — "the log starts here" is the easiest tamper there
is.

## Risks / Trade-offs

- **What this change cannot prove.** A hash chain in a file that one party can
  rewrite proves only that the file is internally consistent. Anyone able to
  edit an entry can rehash every entry after it and present an intact chain
  that is not the one that was written. The readout will say "intact" and be
  wrong. This is not a defect to be fixed here — it is the precise thing
  `log-anchor` exists to close, by putting the latest hash somewhere its holder
  cannot rewrite. Until then the readout's verdict must be read as "no
  accidental or careless tampering", never as "untampered", and §7 says so
  where somebody will see it.
- **The log grows without bound.** One line per accepted event, forever,
  plus one per verification. A round is tens of lines, so this is years away
  from mattering for one local player, and every remedy — rotation, pruning,
  compaction — is in tension with an append-only chain and needs the anchor
  decided first. Recorded, not solved.
- **Reading the whole file to verify is O(n).** The readout verifies on every
  read. Fine at this size; it is the obvious thing to make incremental later,
  and doing it now would mean caching a verdict, which is a thing that can be
  stale and wrong in the one place staleness must not happen.
- **The server will chain an event type the game does not have,** if something
  sends one. Argued above, and the mitigation is the size bound and the address
  guard, not a second copy of the fifteen.
- **A failing log never stops the round.** If the server is down or the post
  fails, the recorder gives up on that entry and the round continues, because a
  listener that throws must not break a game
  (`web/src/services/round-runtime.ts:114-123`). The consequence is a gap the
  chain cannot see: the sequence numbers stay contiguous because the server
  assigns them, so a dropped event leaves no hole to find. The readout shows
  how many entries it has and the harness shows what it tried to send, which
  makes a gap visible to somebody watching but does not make it provable.
  Worth naming because it is the one hole the chain genuinely cannot cover.

## Migration Plan

Nothing to migrate. No stored data changes shape and no existing file is read
or rewritten; the log is a new file that does not exist until the first entry is
appended. An absent log is an empty chain and a valid one, and a server started
on an old working tree behaves as it does today until something is recorded.

`.log.jsonl` joins `.payments.jsonl` and `.reports/` in `.gitignore` — it is
local, it is a record of one machine's play, and it is never committed.

## Open Questions

None blocking.

Two things are left open deliberately rather than decided here:

- **Whether rejections and refusals get recorded,** and whether that is this
  chain or a different one. Both are announced and both are plainly useful for
  a different purpose — showing a player why something was turned down, or
  showing that the rules were applied rather than merely claimed. It is not in
  this change's brief, and adding it would double the chain's vocabulary before
  the anchor has pinned the first half down. Goes to
  `docs/handoff/obligations.md` as a deferred question, not into this change.
- **What a reader outside this repo needs in order to verify a chain.** The
  verification is a function in `server/src`, which is the right place for it
  today and the wrong place for a third party. The anchor change is what makes
  the question real; until a hash is on chain there is nobody to verify for.
