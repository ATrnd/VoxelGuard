# Design

## Context

See `proposal.md` — Why. What shapes the approach:

- **The stand-in's shape is already right.** `PaymentPort` in
  `web/src/game/payment.ts` takes an `OrderRef`, a `LegitAgent` and an `Amount`,
  and answers `{outcome: 'paid', transactionRef}` or
  `{outcome: 'failed', reason}` — a failure is a value. The real implementation
  fits behind the same port.
- **Verification is the precedent to copy.** `web/src/services/verification.ts`
  asks the server; `server/src/http.ts` routes `POST /verify`;
  `server/src/chain.ts` wraps the node behind a one-method interface that never
  throws and owns its own deadline. Payment should look like a second instance
  of that pattern, not a new one.
- **The gate has been run.** `@x402/concordium@2.32.0` was inspected before this
  change was planned, and the findings below are from its code, not from its
  documentation.
- **The accounts are funded and checked.** VG Player holds 100.000000 EUDemo and
  20,000 CCD and is on the EUDemo allow list; VG Facilitator holds 20,000 CCD,
  no EUDemo, and is not on the allow list — which the design requires it not to
  need. Neither account has ever signed a transaction.

## Goals / Non-Goals

**Goals:**

- EUDemo moves from the player to the merchant, confirmed against the chain.
- The game core learns nothing about assets, atomic units or chains.
- Every failure mode is a value, and every wait ends.

**Non-Goals:**

- Anchoring the order ID with `register-data` — the log change owns it.
- A player-facing payment UI. Not specified; never invented here.
- Wiring `main.ts` for players. That still waits on real delivery.
- Replacing the dev harness's stand-in payment. It stays.

## Decisions

### The server pays; the browser only asks

The browser holds no key, so it cannot sign. Both the player's key and the
facilitator's key are server settings, and the browser's `PaymentPort`
implementation is a thin client over `POST /pay` — exactly as
`services/verification.ts` is over `POST /verify`.

_Alternative considered:_ the player signs in the browser, via a wallet or an
injected key. Rejected — it breaks "the browser never holds keys", and the
project has no wallet integration. It is worth noting this makes the "player"
key a server-side demo key rather than a real user's wallet; that is a known
property of the demo, not a thing to hide.

### The server owns the price; the browser's amount is checked, not trusted

The server is the merchant, so the price is the server's. The browser still
sends the amount it believes it is paying, and the server **refuses the payment
if it disagrees** with its own price for that order.

_Alternative considered:_ let the browser's amount be authoritative. Rejected —
a price the client decides is a price the client can lower. _Also considered:_
drop the amount from the request entirely. Rejected — then a browser showing one
price while the server charges another is undetectable; sending it and checking
it makes the mismatch loud, which is the project's standing preference.

### Prices are built as explicit atomic units, in one place

`parsePrice` in `@x402/concordium` short-circuits on an object carrying
`amount`: it requires `asset` and passes both through untouched, never
consulting `DEFAULT_ASSETS`. Money strings take the other branch, into
`getDefaultAsset`, which knows **only USDR** on both mainnet and testnet and
throws for anything else.

So: one module builds every price as `{amount, asset: 'EUDemo'}` with the amount
already in atomic units (6 decimals), and no other module may construct a price.
A money string must be unexpressible rather than merely avoided — the project's
standing rule is that anything that matters is a compile error, so the price
type should not have a shape a money string could occupy.

This is also why EUDemo needs no custom asset registration: the explicit branch
never looks EUDemo up. The decimals are ours to apply, since that branch does no
conversion.

### EUDemo is named in `spendControls.allowedAssets`, with a cap

`@x402/core` allows, by default, only assets `findDefaultAsset` recognises —
USDR alone, on Concordium — under a $1 ceiling. An unlisted EUDemo accept is
filtered out client-side before the selector sees it, so EUDemo must be named
explicitly, with a cap.

`spendControls: false` is never used. It disables asset checking *and* every cap
at once, which is the opposite of what a change moving real value should do.

### Settlement is confirmed by re-reading the chain, through the existing seam

The facilitator's settle returns `{success, network, transaction: txHash,
payer}`. `success` is a claim; the design treats the `txHash` as the only useful
part and confirms it by reading the chain.

This means extending the `ChainClient` seam in `server/src/chain.ts` with a
second read-only question — the status of a transaction — rather than adding a
second way to reach the chain. That keeps `server-runtime`'s requirement that
asking the chain happens "only through one small interface, so a test can supply
a stand-in that answers without a network".

Three outcomes must stay distinct, and the existing `ChainStatus` shape shows
how: **settled**, **not settled** (the chain records a rejection), and **could
not confirm** (the chain was unreachable, or the deadline passed). The third is
not a failed payment and must never be reported as one — the project's "an
outage is never a verdict" rule, applied to money.

### Our own deadline wraps the library's

`@x402/concordium` ships `DEFAULT_FINALIZATION_TIMEOUT_MS = 60000`. It is passed
through, but the deadline that governs is ours, built the way
`server/src/chain.ts` already does it: a `Promise.race` against a timer that is
always cleared, so nothing keeps the process alive. The reasoning in that file
applies unchanged — "the library has an option" is a weaker promise than "this
function returns within the time".

Confirmation may need more than one look at the chain. It gets a bounded number
of attempts under one overall deadline; no `while` that can spin.

### Settings follow the existing `CCD_` convention

`server/src/config.ts` is the only module that touches `process.env`. Four new
settings, all required, no defaults:

| setting                       | what it is                              |
| ----------------------------- | --------------------------------------- |
| `CCD_PLAYER_ACCOUNT`          | VG Player's address, base58             |
| `CCD_PLAYER_SIGNING_KEY`      | VG Player's signing key — **secret**    |
| `CCD_FACILITATOR_ACCOUNT`     | VG Facilitator's address, base58        |
| `CCD_FACILITATOR_SIGNING_KEY` | VG Facilitator's key — **secret**       |

These names supersede the informal `VG_PLAYER` and `VG_FACILITATOR` in
`docs/HANDOFF.md`, which named keys rather than settings. The `CCD_` prefix
matches every other Concordium setting already there, and splitting account from
key means a pasted key never has an address concatenated into it.

`.env.example` gains all four with placeholder values only. `Problem` already
has nowhere to put a value, so a refusal naming them cannot leak them — no new
mechanism needed, which is the point of that design.

### The network check joins the existing suite

`server-runtime` requires "exactly one clearly marked check that calls the real
testnet". The project already satisfies that with two *files* under one marked
command (`npm run test:network`), so payment's live check is added to that same
command rather than becoming a second one. No spec change; the requirement is
about one marked, excluded entry point.

**A live payment check spends real testnet EUDemo.** VG Player holds 100, so the
check must pay a small amount and must not be runnable by accident — it is
already excluded from `npm run check` and the pre-commit hook, and that
exclusion is now load-bearing in a way it was not for a read-only badge check.

### The round trip is tested over a real socket

The spec requires a real HTTP round trip exercised by a real HTTP check. In
practice: start the server on an ephemeral port, make an unpaid request, assert
the payment-required answer and its requirements, then repeat the request with
the signature. Calling the handler directly would pass while a header never left
the process — which is precisely the failure the project has already been bitten
by once, when a stand-in and the real thing disagreed about what decides an
answer.

The headers' exact names come from the protocol, and the implementation should
read them from `@x402/core` rather than writing string literals; a literal that
drifts from the library is a silent 402 loop.

## Risks / Trade-offs

- **A live check spends real value** → small amounts; excluded from standard
  checks and the hook; VG Player's balance is finite and worth watching. It can
  be re-read with the same read-only query used to plan this change.
- **The player's key lives on the server** → honest about being a demo account,
  never a real user's. The server still binds to loopback only, and it is now
  holding something worth stealing, which strengthens the case for that
  constant not becoming a setting.
- **`@x402/*` is young, and this is a hand-verified reading of its 2.32.0
  source** → the gate confirmed the two load-bearing behaviours in code rather
  than documentation, and the by-hand browser step on each change stays. A
  stand-in and the real thing can disagree about what decides an answer; only a
  browser finds it.
- **A payment could succeed on the chain while we report failure** (confirmation
  deadline passes, chain unreachable) → the "could not confirm" outcome is
  deliberately distinct from "did not happen" so nothing claims the money did
  not move. A payment reported unconfirmed leaves a `txHash` worth keeping, so
  the reason should carry it. Reconciling an unconfirmed payment on a later
  reload needs a persisted order book, which does not exist yet — see Open
  Questions.
- **EUDemo's allow list is a third party's** → VG Player's membership was
  confirmed on chain, but it is not ours to grant. If it were revoked, payments
  would fail with a refusal from the token, not a bug in this code; the failure
  reason should make that legible.
- **Two sources for one price** (server's and browser's) → mitigated by refusing
  on mismatch rather than preferring one silently.

## Migration Plan

Nothing to migrate: no persisted payment data exists, and the stand-in stays for
the dev harness. The real port is wired only in the player direction, which is
still unreachable until delivery is real — so this change can land without being
reachable by a player, and be exercised by the harness and the live check.

Rolling back is removing the route and the settings; no on-chain state is ours
to undo.

## Open Questions

- **Where the merchant's price for an order comes from.** This change needs one
  price for the one service in scope, so a constant is enough. A real price list
  belongs with the service catalogue, which does not exist yet.
- **What happens to an unconfirmed payment on reload.** Orders do not survive a
  page reload today, so there is nowhere to record "paid but unconfirmed". This
  is the persisted-order-book obligation, not this change's.
- **Whether a payment's individual steps reach the hash-chained log.** The same
  question the verification change deliberately left to the log change, and it
  stays there.
