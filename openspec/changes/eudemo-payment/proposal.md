# Proposal

## Why

Paying is the one step of the round that is still a stand-in. Verification is
real end to end — the browser asks the server, the server asks Concordium, and
the page says which check failed — but a payment still succeeds because a fake
said so. Until a payment moves real value, the core rule "no payment without a
passed verification" guards nothing that costs anything.

This is also the first change that touches a secret. The rules about keys in
`docs/HANDOFF.md` have been theoretical so far; this change is where they start
being enforced by code.

## What Changes

- **EUDemo is paid over x402 on Concordium testnet**, replacing the stand-in
  payment port in the player direction. The dev harness keeps its stand-in.
- **A real HTTP round trip.** The browser asks the server to pay, the server
  answers `402` with payment requirements, and the paying request carries the
  payment signature. The round trip is exercised by a test over real HTTP, not
  in-process — an in-process flow cannot catch a header that never arrives.
- **A price is always an explicit `{amount, asset}` in atomic units**, never a
  money string. A money string would resolve through `getDefaultAsset`, which
  knows only USDR and would throw; the explicit form needs no custom asset
  registration at all. EUDemo has 6 decimals, so the conversion is ours to do.
- **EUDemo is listed in `spendControls.allowedAssets` with a cap.**
  `spendControls: false` is never used — it disables every cap at once.
- **Settlement is confirmed by re-reading the chain**, never by trusting the
  facilitator's report. A facilitator that says `success` is a claim; the
  transaction on the chain is the fact.
- **Every wait has our own overall deadline**, wrapping the library's 60 s
  finalization default, as `server/src/chain.ts` already does for the node. No
  polling loop that can run forever.
- **Two new secret settings**, named in `.env.example` with placeholders only,
  pasted by the user: `CCD_PLAYER_SIGNING_KEY` and
  `CCD_FACILITATOR_SIGNING_KEY`, with their accounts as
  `CCD_PLAYER_ACCOUNT` and `CCD_FACILITATOR_ACCOUNT`.
- **The facilitator signs and pays the CCD fee only.** It never holds EUDemo and
  needs no allow-list entry.

Out of scope, deliberately: order-ID anchoring with `register-data`, which
belongs to the log change; and a player-facing payment UI, which is not
specified yet and is never invented here.

## Capabilities

### New Capabilities

- `x402-payment`: paying EUDemo over x402 — how a price is stated, which assets
  a payer will accept, the `402` round trip and its headers, who pays the chain
  fee, how settlement is confirmed independently of the facilitator, and the
  deadline on every wait.

### Modified Capabilities

- `server-runtime`: a new request that pays for an order, two new required
  settings holding keys, and the rule that a paying request carries no key and
  no account.

The `shared-types` capability is **not** modified, though this change is what
finally moves the payment request and result into the shared package. That move
is the handoff's deferred obligation, but at spec level it is already required:
"any description of data that both the browser and the server must agree on
SHALL be defined once, in the shared vocabulary". Payment types becoming shared
data satisfies that existing requirement rather than changing it, so there is no
delta to write — only work in `tasks.md`.

The `payment` capability is **not** modified. Its port keeps taking an order
reference, a `LegitAgent` and an amount as text "in no blockchain-specific
format": the game core stays ignorant of assets, atomic units and chains, and
everything blockchain-specific lives behind the port in the server. The
`LegitAgent` parameter is what already makes an unverified payment unexpressible,
and that is unchanged.

## Impact

- **New dependencies:** `@x402/core@2.32.0` and `@x402/concordium@2.32.0` in
  `server`. `@x402/concordium` declares `@concordium/web-sdk@^12.0.0`, satisfied
  by the pinned 12.1.0 — no duplicate SDK.
- **Server:** a new payment module, a new route in `http.ts`, new settings in
  `config.ts` and `.env.example`, and a by-hand network check alongside the
  existing one.
- **Web:** a real `PaymentPort` implementation in `services`, mirroring
  `services/verification.ts`. `main.ts` moves one step closer to being wired for
  players, but stays half wired until delivery is real.
- **Secrets:** the server holds both keys; the browser holds none. This is why
  the player's key is a server setting rather than something the browser signs
  with.
- **Docs:** two stale lines in `docs/HANDOFF.md` are corrected — the default
  asset table holds USDR only (not "CCD and USDR"), and EUDemo needs no custom
  registration when priced as explicit atomic units.
