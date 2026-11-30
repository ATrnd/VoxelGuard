# Voxel Guard — handoff

## Where the project stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand with real money in the middle**: verification asks
the Concordium agent registry, and payment moves real testnet EUDemo over x402
to the agent's own on-chain wallet, confirmed by re-reading the chain. No
delivery, no log, no player-facing UI.

**15 capabilities, 173 requirements** in `openspec/specs/`:

| capability           | reqs | what it owns                                            |
| -------------------- | ---- | ------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                    |
| `server-runtime`     | 21   | where the server listens, configured, and its routes    |
| `round-runtime`      | 20   | the player's actions, guards, findings, unresolved      |
| `dev-round-page`     | 16   | the harness: a round played by hand, and only in dev    |
| `x402-payment`       | 14   | how EUDemo is priced, paid, and confirmed on chain      |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means      |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why        |
| `game-events`        | 11   | the fifteen events, recordable by construction          |
| `orders`             | 11   | a payment's promise, outliving its round                |
| `agent-identity`     | 9    | who an agent is; the one reveal operation               |
| `fake-services`      | 5    | deterministic stand-ins, never in production            |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes |
| `shared-types`       | 5    | the vocabulary the browser and the server share         |
| `delivery`           | 4    | opaque reference, view and download                     |
| `round-steps`        | 4    | the six-step journey                                    |

**Tests:** 906 (356 web, 353 server, 177 agent, 20 registry), plus 11 read-only
live checks run by hand (`npm run test:network --workspace @voxel-guard/server`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. **15 changes archived.**

**One active change, part-built: `merchant-agent`**, **33/55 tasks** — §1–§5
done, committed and pushed; §6 (the optional summary) next, paused at 6.1, which
is done: the `ANTHROPIC_API_KEY` placeholder is in `.env.example` and the key
itself is yours to paste. Resume at 6.2. The rest of this section describes the change as
_planned_; `openspec/changes/merchant-agent/` is authoritative for what is
actually built. Split in two. **Part one** is the agent as its own service — a new `agent/`
workspace on its own loopback port, the x402 merchant endpoint moved out of the
server, its own on-chain payment check, a Concordium-native report in markdown
and JSON, one report per order, and an optional AI summary. **Part two**
(`agent-delivery`, not yet written) wires the real delivery port through the
server to the agent and ends a round with a real report; that is the half that
needs a by-hand browser step.

**Still open:** `main.ts` is half wired (dev direction only); orders do not
survive a page reload; delivery's result type is not shared yet; the EUDemo
price lives in two places (`server/src/price.ts` and the harness's
`payAmountFor`) because the browser cannot import the server — safe only because
`/pay` refuses a mismatch loudly. Open decisions never to be guessed are in
`openspec/config.yaml`.

**How to run it** is in `README.md` and `web/src/dev/README.md`.

## What was proven this session

- **A real EUDemo payment from the dev page.** Both switches ticked,
  `agent-legit` verified against the registry, the control read
  `pay 0.25 EUDemo`, `payment-made` arrived with an order, delivery was
  collected. On chain: tx `3fd36b2f…13605`, finalized, one `TokenTransfer` of
  250000 EUDemo from the player to **agent 1309's own wallet**; the player is
  0.25 lower and the facilitator paid the fee in CCD while holding **no**
  EUDemo. A by-hand live check did the same earlier (`775fcf9f…e946`).
- **The ledger path fix.** It was cwd-relative and the first live payment put it
  in `server/server/`, which would have let a restart from another directory pay
  an order twice. Now absolute from the module's own URL, verified identical
  from four working directories, entries moved rather than discarded, and
  git-ignored (it was never committed).
- **The `realPayment` switch**, off by default, labelled as spending real
  EUDemo, and paired with `realVerification` — the server re-establishes the
  verdict before paying, so the two cannot disagree about who the agent is.
- **`resolve-pending-payment`**, built and archived: a submitted-but-unconfirmed
  payment is kept with its order and resolved by asking the chain again.
- **The one gap:** a payment that _genuinely timed out_ has never been resolved
  against the real chain — a testnet cannot be made to time out on request, so
  the timeout alone is still stood in. Everything either side of it ran for
  real. If a real one occurs the ledger holds it as `pending-unknown` and
  `/payment-status` finishes it.

## Key design decisions, and why

- **Never a money string for EUDemo — explicit atomic units only.** Measured:
  `'$1.00'` does **not** throw, it silently resolves to USDR. The explicit
  `{amount, asset}` form short-circuits before the default asset table is
  consulted, so EUDemo needs no registration; a money string needs EUDemo to be
  a known asset and there is no loud failure to catch a typo. The price type has
  no shape a string can occupy — that type is the whole defence.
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

## Review notes for merchant-agent

**Settled, and already applied** (§1–§5 are built, committed and pushed):

- **The round-trip test survived the move**, but as two files rather than one.
  It was the facilitator's only coverage and the agent may not import the
  server, so the agent's eleven cases now run against a facilitator built from
  the x402 library, and `server/src/facilitator.test.ts` is new and covers
  ours. The real pairing of the two is the live check's job, and that gap is
  written into both files.
- **The report contents were proposed with a live sample and approved** on
  2026-11-29. A live probe found six of the originally planned figures read
  **zero** on testnet, so the figure list changed — see `design.md`. The window
  is 20 blocks, read in parallel and bounded, which measurement showed is
  nearly free.

**Still to apply:**

- **Use Haiku 5.5 for the report summary, not Opus.** `claude-haiku-5-5`,
  confirmed against its model page on 2026-11-29. **Its thinking rules are in
  places the opposite of Opus 5.5's, so do not carry settings across:** Opus 5.5
  rejects `thinking: {type: 'disabled'}` at every effort level, while Haiku 5.5
  _accepts_ it at `medium` and below. It is still not used — the docs name
  thinking-off **and** `low` effort as the two conditions under which this model
  leaks reasoning-like text into the visible reply, which in a player-facing
  report is a defect. So: adaptive thinking (omit the field), `effort: 'medium'`
  set explicitly, `max_tokens` ~2048 because thinking counts toward it. There is
  **no server-side fallback** on this model and a re-sent refusal usually
  refuses again, so a refusal maps straight onto the plain report with no retry.
  The prompt must never ask for reasoning: that can be declined outright as
  `reasoning_extraction`.
- **Stop at the `ANTHROPIC_API_KEY` step** (task 6.1) so the key is pasted by
  hand. The agent serves fine without it: no key simply means no summary.
- **Stop after each section of `tasks.md`**, report, check, commit, push, and
  wait for the go-ahead. Proposals stay at about 20 tasks; a bigger plan gets
  split before any of it is applied.

## Standing rules

- **Use the Node in `.nvmrc`** (26.13.1) for every command.
- **Before any probe that reverts files, commit or stash first.** Never
  `git checkout` over uncommitted work — it has destroyed work once.
- **Never print, log or commit secrets.** A config refusal names settings, never
  values. The server holds the keys; the browser never does.
- **Keys are pasted by the user only.** Never generate, invent or commit one,
  and never ask for one in a tracked file.
- **Never invent UI layout or visuals**, and never guess an open decision.

## The next changes, in order

1. **`merchant-agent` part one** — the agent as its own service: its x402
   endpoint, its own on-chain payment check, the report, the store, the optional
   summary. Planned, 0/48 tasks.
2. **`merchant-agent` part two** (`agent-delivery`) — the real delivery port
   through the server to the agent, the dev page's view and download, and a
   round that ends in a real report.
3. **The hash-chained log, and its anchor.** It subscribes as a listener and
   needs no new vocabulary: the runtime already announces every accepted event,
   rejection, refusal and state change. Where the deferred
   checks-in-the-log question gets decided.
4. **Age verification** as a real unlock gating other, locked features.
