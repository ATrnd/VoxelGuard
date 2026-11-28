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
`getDefaultAsset`, which knows **only USDR** on both mainnet and testnet.

**The gate measured this and the plan had it wrong.** A bare money string does
*not* throw: `getDefaultAsset(network, undefined)` returns index 0 of the
default table, so `'$1.00'` resolves to **USDR**, silently, with nothing
reporting that EUDemo was not used. The throw exists only when a money string
names a ticker the network lacks — `'$1.00 EUDemo'` fails, `'$1.00'` does not.
A silently wrong asset is the worse failure, and it removes the loud failure the
plan assumed was there as a backstop.

So: one module builds every price as `{amount, asset: 'EUDemo'}` with the amount
already in atomic units (6 decimals), and no other module may construct a price.
A money string must be unexpressible rather than merely avoided — the project's
standing rule is that anything that matters is a compile error, so the price
type should not have a shape a money string could occupy. Given that a bare
money string pays USDR without complaint, this is the only thing standing
between a typo and the wrong asset moving.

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

### The payee comes from the registry, in a second question

Probed against the real registry while planning this change: `check_badge`'s
payload carries `token_id`, `on_chain.owner_account`, the card hash and the
checks — but **no payment wallet**. CIS-8004 keeps the payment-routing wallet
separately, reachable as `get_agent_wallet(token_id)` ("Base58 AccountAddress to
route payments to", null when unset). `agent_of(token_id)` returns it alongside
the rest of the record in one call.

So establishing where to pay is a second question to the registry, keyed by the
`token_id` that `check_badge` already returned — no address-to-id mapping
needed. It goes through the existing `RegistryClient` seam rather than a new
path to the registry.

**A trap worth naming:** for agent 1309 the payment wallet and the owner account
are *the same address* (`3X1Ko…`). An implementation that wrongly read
`owner_account` would therefore pass every test against the cast and be wrong
for any agent that routes payments elsewhere. The spec requires the value to
come from the wallet answer, and the fixture used to prove it must have wallet ≠
owner — otherwise the test cannot fail. This is the same shape of defect the
project has already been bitten by once, when every cast member shared the legit
agent's token.

Both cast wallets were checked on chain: 1309's wallet and 1484's wallet each
hold 100 EUDemo and are on its allow list, so a payee can actually receive.

### The agent verifies again at the moment of paying

The browser's `LegitAgent` type makes an unverified payment unexpressible *in
the browser*. That is a guarantee about the game core, not about the server: the
server's `/pay` is reachable without the browser, and a type in `web` constrains
nothing on the wire. So the server asks the registry again before paying, and
the verdict it acts on is the one it just established.

This means a payment costs two registry round trips plus the chain reads. That
is accepted: a stale verdict moving money is the thing being prevented, and the
registry's own timeout already bounds it.

_Alternative considered:_ trust the verdict from the round's earlier
verification, passed through the request. Rejected — it is a verdict arriving
from outside, which `/verify` already refuses on principle, and it would make a
revoked badge payable for as long as a page stayed open.

### A payment is recorded on disk before it is submitted

An order must never be paid twice, including across a restart, so the record has
to be durable and has to be written *before* submission. Written after, a crash
between submitting and recording loses the payment entirely — the worst case,
because the money moved and nothing knows.

The record is keyed by order reference and moves through: **recorded →
submitted (with the transaction hash) → settled / rejected / pending-unknown**.
A payment attempt for an order that already has a record in any state other than
rejected is refused without submitting. On startup, any record left `submitted`
or `pending-unknown` is resolved by reading the chain — never by submitting
again.

This is the project's first durable state, and it is deliberately **not** the
order book. The orders obligation in `docs/HANDOFF.md` is about the player's
order surviving a reload; this is a payment ledger the server owns, which the
browser never reads. Conflating them would put the game's state in the server.
A file holding one JSON record per order is enough; nothing here needs a
database, and the format should be dull because the log change may later want to
read it.

_Alternative considered:_ in-memory guard against double payment. Rejected
outright by the requirement — it cannot survive a restart, which is precisely
when a double payment is most likely.

### A cap and a balance check, before signing

Two separate limits, deliberately both:

- **The client-side `spendControls` cap** filters what a payer will accept from
  a merchant's demand. It guards against a merchant demanding too much.
- **A server-side per-payment cap**, configured, checked before signing. It
  guards against our own code computing a wrong price. `spendControls` cannot
  do this job, because the same process is stating the demand.

The balance check reads the payer's EUDemo balance before signing and refuses if
it does not cover the amount. Refusing early turns "the transaction was
rejected on chain, fee spent" into "we did not try". Reading the balance is the
same read-only PLT account query used to plan this change, and needs no key.

A refusal names the cap without printing its configured value, matching
`Problem`'s discipline in `config.ts`.

### Payer, merchant and facilitator are three modules, not three roles

Each is its own module with its own entry point, and they talk over HTTP:

- the **merchant** answers `402` with the requirements and verifies the payment,
- the **payer** holds the player's key and signs against those requirements,
- the **facilitator** holds the fee-paying key and submits to the chain.

`@x402/concordium` has an export per role (`./exact/client`, `./exact/server`,
`./exact/facilitator`), so this follows the library's own seams rather than
inventing a split. Collapsing them would make the `402` round trip a function
call, and the protocol-level check meaningless — the very thing task group 1's
gate and the round-trip test exist to prevent.

The cost is honest: three modules and real sockets in tests are more setup than
one function. The benefit is that each can be replaced by a real external
party — which is what change 2, agent 1309 as its own service, will need.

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

| setting                       | what it is                                     |
| ----------------------------- | ---------------------------------------------- |
| `CCD_PLAYER_ACCOUNT`          | VG Player's address, 50 base58 characters      |
| `CCD_PLAYER_SIGNING_KEY`      | VG Player's key, 64 hex characters — **secret** |
| `CCD_FACILITATOR_ACCOUNT`     | VG Facilitator's address, 50 base58 characters |
| `CCD_FACILITATOR_SIGNING_KEY` | VG Facilitator's key, 64 hex — **secret**      |
| `CCD_PAYMENT_CAP_ATOMIC`      | the per-payment cap, in EUDemo's smallest unit |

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
- **1309's payment wallet equals its owner account** → a wrong implementation
  passes against the cast. The fixture proving the payee's source must have
  wallet ≠ owner, so the test can fail.
- **The ledger is written before submission, so a crash can leave a record with
  no transaction** → that state is `recorded`, and resolving it means reading
  the chain for the payer's recent transactions rather than assuming either way.
  The conservative reading is that it may have been submitted, so it blocks a
  second attempt until resolved — a stuck order is better than a double payment.
- **A refused payment leaves a record** → only `rejected` records permit a
  retry, so a refusal before signing must be distinguishable in the ledger from
  a submitted-and-rejected transaction, or a legitimate retry becomes
  impossible.
- **Three modules and real sockets make tests slower and more fragile** → they
  stay off the standard check's critical path where possible, and the live
  payment check is opt-in twice over (see tasks).

## Migration Plan

There is nothing to migrate *into*: this change introduces the payment ledger,
so the first run starts with an empty one and every record it reads is one it
wrote. The stand-in stays for the dev harness. The real port is wired only in
the player direction, which is still unreachable until delivery is real — so
this change can land without being reachable by a player, and be exercised by
the harness and the live check.

Rolling back means removing the route and the settings. The ledger file is then
orphaned rather than wrong, and must be read before being deleted: a record left
`submitted` or `pending-unknown` may name a transaction that moved real value.
No on-chain state is ours to undo.

## Open Questions

- **Where the merchant's price for an order comes from.** This change needs one
  price for the one service in scope, so a constant is enough. A real price list
  belongs with the service catalogue, which does not exist yet.
- **Where the ledger file lives, and what prunes it.** The server owns it and
  nothing else reads it yet, so a path beside the server's own files is enough.
  Nothing prunes it in this change; it grows by one record per order, which at
  demo scale is not a problem worth solving before the log change decides
  whether it wants to read the same file.
- **Whether a payment's individual steps reach the hash-chained log.** The same
  question the verification change deliberately left to the log change, and it
  stays there.
