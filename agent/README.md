# @voxel-guard/agent

The merchant agent: the party that sells the market data report.

It is a **separate process on its own loopback port**, not a module of the
server, and that is the point of it. The game can ask it for a report; it cannot
talk it into one. The agent states its own price, asks the registry where it is
paid, and establishes from the chain that it really was paid — before anything
leaves.

## What it will not take anyone's word for

- **Its price.** Stated in the `402`, in explicit atomic units. A request that
  carries an amount, a price or an asset is rejected rather than ignored.
- **Where it is paid.** Asked of the Concordium agent registry, keyed by its own
  CIS-8004 token id. Never a setting, so there is no second source of truth to
  drift from the chain.
- **Whether it was paid.** Read from the chain: the transaction is final, its
  EUDemo transfer went to the agent's own wallet, and the amount was at least
  the price. The transaction it checks is the one its own settlement produced,
  not one a request named. A settled x402 payment is not sufficient on its own.

What a caller may name is the order — `GET /report?order=…` — and the order
decides nothing. A paid request naming none is refused _after_ its payment
verifies and _before_ it settles, so a report that was never going to be handed
over costs a refusal rather than money.

## It holds no key

The merchant role signs nothing, so there is no account and no signing key in
its settings — there is no field one could go in. The fee-paying key belongs to
the facilitator, which belongs to the server; the agent only ever reaches it
over HTTP.

The one secret it can hold is `ANTHROPIC_API_KEY`, for the optional AI summary,
and it is **optional**: no key means no summary, which is not a failure. A
report without one is complete. Every other absence behaves the same way — a
timeout, an error, or a declined request all deliver the plain report.

## Running it

```sh
npm run dev --workspace @voxel-guard/agent   # or `npm run dev:agent` from the root
```

Settings are named in the repository's `.env.example`; the root `README.md` says
which ones the agent reads. **Start order does not matter.** The merchant cannot
exist until a facilitator answers — building it asks one what it supports — so
if the facilitator is not there the agent starts anyway, keeps trying, and says
so on `/health` until it connects.

```sh
curl http://127.0.0.1:8788/health   # {"ready":true} once it can sell
curl http://127.0.0.1:8788/report   # 402 and the payment requirements
```

It listens on `127.0.0.1` only. That is a constant in the code rather than a
setting, because a setting is how loopback becomes reachable by accident.

## The report

Markdown to read and JSON to keep, from one reading of the chain, so the two can
never describe different numbers. **Every figure names the block it was read
at** — the report's whole claim is not "trust this" but "ask the same node the
same question". A section the node could not answer is left out rather than
shown empty.

One order has one report, byte for byte: the produced report is stored and a
second ask returns the stored bytes without touching the chain. A report
produced at height H says height H forever.

## Checks

```sh
npm run test --workspace @voxel-guard/agent          # no network, no opt-in
npm run test:network --workspace @voxel-guard/agent  # by hand; read-only
```

The live checks need `VG_ALLOW_LIVE_PAYMENT=yes`, and the one that calls the
Anthropic API needs `VG_ALLOW_LIVE_SUMMARY=yes` as well. They are excluded from
`npm run check` and from the pre-commit hook, so a commit never needs the
internet. None of them spends EUDemo: the paid order they build a report for was
paid once and is final on chain.
