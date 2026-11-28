# Proposal

## Why

Agent 1309 is an identity with nothing behind it. It has a CIS-8004 token, a
pinned Agent Card and a payment wallet, and the game verifies all three for
real — but the thing the player pays is a stand-in, and the thing they receive
is a string. The round's last step is the only one still make-believe.

The card already claims a market data report paid in EUDemo over x402. This
makes that claim true: a separate service that sells the report, checks its own
payment on the chain, and delivers something a player can actually read.

It is also the first time the game's three parties are three *processes*. The
payer and the facilitator are the server's; the merchant belongs to the agent,
and an agent that trusts the game server's word about its own payment is not
much of an independent party.

## This is two changes, and this is the first

Scope-checked against the last two changes: this is roughly twice either. It
splits along a seam that is already real — the agent can be sold from and
tested through `curl` without the game knowing it exists.

1. **`merchant-agent`** (this change): the agent as its own service — its x402
   endpoint, its own on-chain payment check, the report, the store, the optional
   summary. Exercised by tests and by hand; the game is untouched.
2. **`agent-delivery`** (next): wiring the real delivery port through the server
   to the agent, the dev page's view and download, and a round that ends with a
   real report. That one touches `delivery`, `server-runtime` and
   `round-runtime`, and is the one that needs a by-hand browser step.

Doing them together would mean a change whose by-hand step cannot run until the
last task, which is how the amount bug reached a browser.

## What Changes

- **A new `agent/` workspace**, its own process on its own port, **loopback
  only**. It shares `@voxel-guard/shared-types` and imports nothing from `web`
  or `server`; lint enforces that rather than a README asking for it.
- **The merchant endpoint moves out of the server.** `server/src/merchant.ts`
  becomes the agent's; the server keeps the payer and the facilitator. The price
  comes from the agent, never from the caller.
- **The agent checks its own payment on the chain** before delivering:
  finalized, to **its own wallet**, for the right amount. It asks the registry
  for that wallet by its own token id rather than being told what it is, so
  there is one source of truth for where it gets paid. The game server's word is
  never sufficient.
- **A Concordium-native report**, read-only from the testnet node, every figure
  carrying the block it was read at: chain height and finalized height, that
  block's time, transaction count, size and energy cost, the transactions-per-
  block average, finalization count, and EUDemo's own supply, decimals and
  feature flags. All confirmed available from the pinned SDK — see `design.md`.
- **Markdown to view, JSON to download**, both tied to the order reference.
  These map onto the existing delivery port's `viewHandle` and `downloadHandle`
  without changing it.
- **An optional Claude summary**, when an API key is configured: a short
  plain-language reading of the numbers, **labelled as AI-written**, under its
  own deadline. Absent key, timeout or failure all fall back to the plain
  report — never to a failed delivery. **Only chain figures reach the prompt.**
- **One report per order.** Asking again returns the same bytes, so a free
  delivery retry can never produce a second or different report. Kept in a small
  local store, git-ignored like the payment ledger.
- **The Agent Card and its gist are untouched.** The card already says what this
  builds; changing it would be changing the thing under test.

Out of scope, deliberately: the hash-chained log and its anchor, refunds, any UI
design, and the delivery wiring (change 2 above).

## Capabilities

### New Capabilities

- `merchant-agent`: the agent as an independent party — where it listens, that
  it holds no Concordium key, that it states its own price, and that it
  establishes its own payment on the chain before parting with anything. Also
  one-report-per-order, which is a property of the seller rather than of the
  report.
- `market-data-report`: what a report *is* — figures read from the chain at
  delivery time, each carrying the block it was read at, in two forms tied to an
  order, with an optional clearly-labelled AI summary that never sees anything
  but numbers.

### Modified Capabilities

None, and both absences are worth stating because each looks like it should be
one:

- **`x402-payment` is not modified.** Its requirement that "the payer, the
  merchant and the facilitator are separate parties" communicating over HTTP is
  what this change *satisfies more fully* — moving the merchant into its own
  process is the implementation that requirement always wanted. Nothing about
  the rule changes.
- **`delivery` is not modified.** Its port already takes an order reference and
  answers with an opaque `viewHandle` and `downloadHandle`, or a failure with a
  reason. Markdown and JSON fit those two handles exactly. That the handles were
  specified opaquely is why a real report needs no new vocabulary.

`server-runtime` is also unmodified: no requirement of it names the merchant,
so the server losing that module is a change to its code and not to what it
promises.

## Impact

- **New workspace:** `agent/` added to the root `workspaces`, with its own
  `package.json`, `tsconfig.json`, vitest configs and lint block. It takes
  `@concordium/web-sdk` and `@x402/*` (both already pinned in the repo) and
  `@anthropic-ai/sdk` as its only new dependency.
- **Server:** loses `merchant.ts` and its tests; `paying.ts` stops starting a
  merchant and points at the agent's URL instead. The payer and facilitator are
  unchanged.
- **Settings — names only, pasted by you.** The agent reads the node and
  registry settings the server already defines, plus:
  `AGENT_PORT` (optional), `AGENT_TOKEN_ID` (its CIS-8004 token id — `1309`),
  `AGENT_URL` (where the server finds it), `AGENT_SUMMARY_TIMEOUT_MS`
  (optional), and **`ANTHROPIC_API_KEY`** — optional, and the only secret. I
  have not read it and will not: say the word and it goes in `.env` the way the
  paying keys did.
- **The agent holds no Concordium key.** It reads the chain and signs nothing —
  the merchant role never needs to. That is worth keeping true.
- **A live check that spends:** proving a real paid order end to end needs a
  real payment, so it reuses `VG_ALLOW_LIVE_PAYMENT` rather than inventing a
  second opt-in.
