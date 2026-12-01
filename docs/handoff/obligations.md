# Open obligations, gaps and deferred questions

## Owed work, not yet scheduled

- **`main.ts` is half wired** — the dev direction only.
- **Orders do not survive a page reload.**
- **A stuck pending has no way to become failed.** Since `agent-delivery` §1,
  every answer after the payment signature has been sent is `pending` rather
  than `refused`, which is what stops an order being paid for twice. The cost
  is that a pending with no transaction can never be resolved, so the order is
  stuck for good — most visibly when a signature is declined and answered with
  a second `402`, which provably settles nothing. The fix is not to read intent
  out of a status code: **compute the transaction hash from the signed payload
  before sending it**, so there is always a hash to ask the chain about, and
  once the payload's expiry has passed with no such transaction on chain,
  resolve it as `failed` — at that point it can never settle, so saying so
  claims nothing about money that is not already true. Not built; recorded here
  deliberately.
- **The EUDemo price lives in two places** — `server/src/price.ts` and the
  harness's `payAmountFor` — because the browser cannot import the server. Safe
  only because `/pay` refuses a mismatch loudly. Removing the duplicate means
  moving the price into `shared-types` or behind a route.

## Owed before the real game page

The player-facing interface is unwritten, and these come before it. **In
order** — the first is required, not merely wanted.

1. **Order references must be unique across sessions.** They restart at
   `order-1` every session today, so a new session's first order collides with
   whatever the ledger already holds for that name. It cost the
   `agent-delivery` by-hand round a wasted press: the first paid attempt was
   refused as already attempted — correctly, and without spending — because an
   earlier live payment had used `order-1`. A player meeting that would see
   their first purchase refused for no reason they could act on, so **this is
   required before the real page exists**, not a tidy-up after it.

   The generator is `newOrderRef` in `web/src/dev/fake-services.ts`, three
   lines of a counter; making it unique (random or time-based) is small. The
   work is the test refactor: **34 assertions depend on the literal `order-1`**,
   29 of them in `round-page.test.ts`, where the page is driven by
   `[data-order="order-1"]`. Those have to discover the reference from the
   runtime instead of naming it. Worth doing together with "orders do not
   survive a page reload" above, since persisting an order implies a reference
   stable and unique enough to persist under.

## Owed before production

Choices that are sound for one local player and must change before the server
faces anybody else.

- **A delivery's reference is guessable.** It is the order reference, so anyone
  who can name an order can fetch the report bought for it from
  `/delivery/view` and `/delivery/download`. Safe today only because the server
  listens on loopback, answers one origin and serves one player. **It must
  become unguessable before the server faces anyone but one local player** —
  most simply by minting a reference when the report is kept and holding it
  beside the report, which also removes the need for the order to be the
  identity. Decided and reasoned in `agent-delivery`'s `design.md`, "The
  delivery's reference is the order, not the transaction".

## Known gap in what has been proven

- **A payment that _genuinely timed out_ has never been resolved against the
  real chain.** A testnet cannot be made to time out on request, so the timeout
  alone is still stood in; everything either side of it ran for real. If a real
  one occurs the ledger holds it as `pending-unknown` and `/payment-status`
  finishes it. See `openspec/changes/archive/2026-11-28-resolve-pending-payment`.

## Deferred questions

- **Whether the checks go in the hash-chained log** gets decided when that
  change is written — see `handoff/next.md`, item 3.

## Open decisions — never guessed in code or specs

The list is in `openspec/config.yaml` under "Open decisions" and that file is
authoritative. In short: the agents' starting look, whether paid agents leave by
themselves after delivery, how the villain's credentials are broken, and the
delivered service's exact content.

**UI specs do not exist yet.** Roadmap, Agent Card, delivery and the rest are
unwritten. Never invent layout or visuals; they get specified together, one
change at a time.
