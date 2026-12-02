# Proposal

## Why

An order reference is minted by a per-session counter, so every session's
orders are called `order-1`, `order-2`, `order-3` again
(`web/src/dev/fake-services.ts:324`). The server's ledger keys on that string
and refuses an order it has already settled — correctly, and without spending.
So the first paid press of every live round lands on a name the ledger already
holds and is refused.

**It costs one more press every round anybody plays.** The `agent-delivery`
round on 2026-12-01 wasted one press. The `hash-chain-log` round on 2026-12-02
wasted **two**, because by then the ledger held `order-1` and `order-2` both
settled. The waste is simply how many orders the ledger holds, and it only ever
grows.

That is awkward for us and unacceptable for a player. They would press Buy, be
told the order was already attempted, and have no way to act on it — the name
collided with something they never did. `docs/handoff/obligations.md` has
recorded this as required-before-the-real-page since `agent-delivery`; it is now
the next change rather than owed work, because every round makes it worse.

## As small as it can be

This change does one thing: **make a reference unique across sessions.** It is
deliberately not the neighbouring work.

It does **not** make orders survive a page reload. `obligations.md` notes the
two are worth doing together, since persisting an order implies a reference
stable enough to persist under — and that is true, which is exactly why this
goes first and alone. A unique reference is a precondition for persistence; the
reverse is not true, and bundling them would mean a storage decision riding
along with a three-line generator.

It does not give the reference any new meaning. It stays opaque: the game does
not read it, the server uses it as a key, and nothing infers anything from its
shape.

## Where the generator belongs, and why it has to move

The counter lives in `web/src/dev/fake-services.ts` and is the **only**
implementation in the repo — there is no production one, so the real game page
would have to invent a second, which is how two generators come to disagree.

It also cannot stay there. `fake-services` exists to be **deterministic** —
"each agent is configured to behave one way, every time" — and a reference
unique across sessions is by definition not. Making the stand-in's counter
unique would quietly contradict the one promise that capability makes.

So the generator moves to `web/src/services/`, which both the harness and
`main.ts` may reach, and `fake-services` stops minting references at all. That
is a new file of about ten lines, not a refactor: the seam it plugs into,
`RuntimeParts.newOrderRef`, already exists
(`web/src/services/round-runtime.ts:64`).

## What Changes

- **A reference is unique across sessions**, not merely within one. Two
  generators built moments apart, in the same process or across a restart, never
  produce the same reference.
- **The stand-ins stop minting references.** `createFakeServices` no longer
  supplies `newOrderRef`; the session supplies it, as it already does for the
  real verification, payment and delivery ports. `fake-services` keeps its
  determinism intact.
- **The tests discover the reference instead of naming it.** The harness page is
  driven by `[data-order="order-1"]` in 40 places in `round-page.test.ts`;
  those find the order on screen and use what they find. This is the bulk of the
  work and the reason the change is not two tasks long.
- **The first paid press of a live round goes through.** That is the whole
  point, and it is what the by-hand round proves.

## Capabilities

### New Capabilities

None. Both halves belong to capabilities that already exist, and the second is
the interesting one: the requirement that the stand-ins are deterministic is
what makes the generator's current home wrong, so this change is read as much in
`fake-services` as in `round-runtime`.

### Modified Capabilities

- `round-runtime`: that a reference identifying an order is unique across
  sessions and not only within one, and that one is minted per attempt rather
  than per order.
- `fake-services`: that the stand-ins do not mint order references, so nothing
  in them has to be non-deterministic.

### Deliberately not modified

- `orders` — what an order *is* does not change. The book keys on a reference it
  treats as opaque, and `orders` already says an order is independent of its
  round and its agent. Nothing there reads the string.
- `dev-round-page` — nothing the harness guarantees changes. It already shows
  orders by reference and addresses its controls by `data-order`; only the
  strings get longer. The large test change is a test change, not a requirement
  change, and saying otherwise would be dressing a refactor up as behaviour.
- `payment`, `x402-payment`, `server-runtime` — the server already treats the
  reference as an opaque key, which is why it has been refusing collisions
  correctly all along. Nothing on the server moves.

### Recorded assumptions

- **Still opaque, still readable.** The reference stays a string nothing parses.
  It should remain legible in a harness readout and in a ledger line, so a
  person can match an order across the two by eye — which rules out nothing but
  argues against a bare random blob.
- **One per attempt, not one per order.** `newOrderRef` is consumed on every
  accepted Pay press, before the payment is attempted
  (`web/src/services/round-runtime.ts:389`). That is already true and stays
  true: a refused attempt has burned its reference, and the next press gets a
  fresh one. It is why a refusal costs nothing but a press.
- **The old references stay in the ledger.** `order-1`, `order-2`, `order-3`
  and `live-100000000` are settled and remain so. Nothing migrates, and the
  collisions simply stop happening.

### Open decisions, left open

- **What a unique reference is made of** — a timestamp with a counter, random
  characters, or a UUID. Each satisfies the requirement, and the requirement is
  what the spec states; `design.md` will pick one and say why, against the
  "legible in two places" assumption above. Not guessed here.

## Impact

- **Browser:** one new file in `web/src/services/` holding the generator;
  `newOrderRef` removed from `web/src/dev/fake-services.ts` and supplied by
  `web/src/dev/round-session.ts`.
- **Tests:** the real work. 40 literal references in `round-page.test.ts` and 5
  in `fake-services.test.ts` become discovered or shape-based. The game-layer
  tests that write their own references — `order-book`, `round-state`, `event`,
  `ids` — are untouched: they construct orders directly and never call the
  generator.
- **Server:** none. No route, no setting, no ledger change.
- **Lint:** none. The generator sits in `services`, which `dev` and the entry
  file may both reach, and the harness page still names nothing under
  `services`.
- **Live check:** one by-hand round, which spends **0.25 EUDemo once** — and
  for the first time the first press is the one that pays, which is the
  evidence the change worked.
- **Not in scope, and not guessed:** orders surviving a page reload; any change
  to what a reference means; any player-facing UI.
