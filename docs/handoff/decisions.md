# Design decisions, and why

The requirements these produced are in `openspec/specs/`; the reasoning for a
single change is in its `design.md` under `openspec/changes/archive/`. What
follows is only the _why_ that no spec states, and that would be guessed wrong.

- **Never a money string for EUDemo — explicit atomic units only.** Measured:
  `'$1.00'` does **not** throw, it silently resolves to USDR. The explicit
  `{amount, asset}` form short-circuits before the default asset table is
  consulted, so EUDemo needs no registration; a money string needs EUDemo to be
  a known asset and there is no loud failure to catch a typo. The price type has
  no shape a string can occupy — that type is the whole defence. See
  `server/src/price.ts`.

- **`spendControls` must list EUDemo, with a cap.** By default a payer accepts
  only assets `findDefaultAsset` knows — USDR alone on Concordium — so an
  unlisted EUDemo demand is filtered out before anything is signed.
  `spendControls: false` is never used: it disables asset checking _and_ every
  cap at once.

- **The payee comes from the registry, never a request or an owner account.**
  CIS-8004 keeps a payment-routing wallet separate from the NFT's owner, and
  `check_badge` returns the owner but not the wallet — so it is a second
  question keyed by the token id that answer carried. For agent 1309 the two
  addresses are _identical_, so an owner-reading bug passes every test against
  the cast; the fixture proving the source must have wallet ≠ owner.

- **A payment that may have moved value is never a failure.** `pending` at every
  layer, kept against its order as runtime state, resolved by asking the chain.
  A failure means no value moved: nothing submitted, or a chain-recorded
  rejection. The shape carries it — `pending` has a transaction, `failed` has
  none.

- **An outage is never a verdict, at every layer.** Chain client, badge check
  and browser ports answer with a value rather than throwing; an unreachable
  card is `unavailable`, never villain.

- **Anything that matters is a compile or lint error — but you have to arrange
  it.** Branded ids, `LegitAgent` so an unverified agent cannot reach the
  payment port, `shared-types` shipping no JavaScript. Yet widening
  `PaymentResult` to three cases produced **zero** errors: producers may return
  a subset of a union, and the one consumer was an `if`/`else` that compiled
  because both branches had a `reason`. The `switch` with a `never` default had
  to be added, and proved by trying to break it.

- **Layers are enforced, not documented** — `eslint.config.mjs` is
  authoritative. A workspace package is not external to `boundaries`, so
  `shared-types` is named as an _element_; the dev page speaks only
  `RoundRuntime`; `three` is confined to `scene` and `assets`.

- **A stand-in and the real thing can disagree about what decides an answer, and
  only a browser finds it.** The harness's villain once verified as _legit_
  because every cast member carried the legit agent's token, and the dev page
  sent the stand-in's decimal amount to a real endpoint that wanted atomic
  units. Hence the by-hand browser step on every change.

- **Every guard is probed in the failing direction**, and specs are written as
  given/when/then so they become tests.
