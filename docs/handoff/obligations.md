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
- **An answer the server could not record leaves a gap nothing can see.**
  Recording never blocks or fails the work, which is the right trade and is
  deliberate — but the chain cannot show the hole, because positions are
  assigned at append and stay contiguous. A verification that answered and was
  not written down leaves no trace in the record at all. The failure is
  reported in the server's own output, and that is the only signal. Closing it
  properly needs a position reserved before the work rather than assigned
  after, which is a different and more fragile design; recorded here
  deliberately.
- **Resolving a pending payment is not recorded.** `/payment-status` answers
  from the ledger without submitting anything and may be asked as often as
  somebody presses a control, so recording every ask would assert work that did
  not happen. Telling a poll that merely _read_ the ledger from one that
  actually _settled_ a payment against the chain needs `PaymentService` to say
  which it did. Small, and inside the payment path, so it wants its own change.
  The same reasoning keeps `POST /delivery` out of the record: it asks where a
  delivery is and hands nothing over.
- **The record grows without bound, and verifying re-reads all of it.** One
  line per verification, payment and delivery, forever; the readout verifies the
  whole file on every read. Years from mattering for one local player, and every
  remedy — rotation, pruning, compaction, incremental verification — is in
  tension with an append-only chain or with a verdict that must never be stale.
  Wants the anchor decided first.
- **The EUDemo price lives in two places** — `server/src/price.ts` and the
  harness's `payAmountFor` — because the browser cannot import the server. Safe
  only because `/pay` refuses a mismatch loudly. Removing the duplicate means
  moving the price into `shared-types` or behind a route.

## Owed before the real game page

The player-facing interface is unwritten, and these come before it. **In
order** — the first is required, not merely wanted.

1. **Order references must be unique across sessions.** They restart at
   `order-1` every session today, so a new session's first orders collide with
   whatever the ledger already holds for those names. A player meeting that
   would see their first purchase refused for no reason they could act on, so
   **this is required before the real page exists**, not a tidy-up after it.

   **It gets worse every time anybody plays.** It cost the `agent-delivery`
   round one wasted press. It cost the `hash-chain-log` round on 2026-12-02
   **two**, because the ledger by then held `order-1` and `order-2` both
   settled, and `newOrderRef` is consumed on every accepted Pay press before
   the payment is attempted. The number of wasted presses is simply how many
   orders the ledger holds, and it grows by one per live round. This is
   therefore the next change rather than owed work — see `handoff/next.md`.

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

- **A delivery's reference is guessable — now only in principle, and the fix
  still stands.** It is the order reference, so anyone who can name an order can
  fetch the report bought for it from `/delivery/view` and
  `/delivery/download`.

  **`unique-order-refs` partly addresses this**, and the boundary is worth
  stating exactly. What improved: a reference is now
  `ord-20261202-143055-a7k3m9x2qp` rather than `order-4`, so guessing one is no
  longer something anybody does by hand or by script. What did **not** change:
  the reference is still the order reference, so one value both names an order
  and unlocks its report, and it is still handed to the browser as an ordinary
  identifier rather than kept as a secret. What is weaker than it looks: the
  stamp is neither secret nor random, so the strength is the **fifty bits** in
  the ten random characters and not the thirty characters' length — that is the
  number to check, not the string.

  So this is downgraded from "trivially enumerable" to "needs a proper
  capability token before the server faces anyone but one local player", and
  **the owed fix is unchanged**: mint a reference when the report is kept and
  hold it beside the report, which also removes the need for the order to be the
  identity. Decided and reasoned in `agent-delivery`'s `design.md`, "The
  delivery's reference is the order, not the transaction".

## Known gap in what has been proven

- **An intact chain is not a proof that the record was not rewritten.** The
  record proves internal consistency only: anybody who can edit one entry can
  rehash every entry after it and present a chain that reads intact. This is
  not a defect to be fixed in the log — it is exactly what `log-anchor` closes,
  by putting the latest hash somewhere its holder cannot rewrite. Until then an
  intact verdict means "nothing careless has happened to this file", and the
  harness says so in those words. Kept as a passing test in
  `server/src/log-chain.test.ts` so the limit is recorded rather than
  discovered.

- **A payment that _genuinely timed out_ has never been resolved against the
  real chain.** A testnet cannot be made to time out on request, so the timeout
  alone is still stood in; everything either side of it ran for real. If a real
  one occurs the ledger holds it as `pending-unknown` and `/payment-status`
  finishes it. See `openspec/changes/archive/2026-11-28-resolve-pending-payment`.

## Deferred questions

- **Whether rejections and refusals are recorded**, and whether that is the
  same chain or another. Both are announced by the runtime and both are useful
  for a different purpose — showing a player why something was turned down, or
  showing that the rules were applied rather than merely claimed. Out of
  `hash-chain-log`'s brief, and adding it would widen the chain's vocabulary
  before the anchor has pinned the first half down.
- **What ties the server's half of the record to the browser's.** A
  server-observed verification carries the claimed token, because `/verify` is
  never told the round or the agent; a browser-reported pick will carry the
  round and the agent. Nothing yet says which pick preceded which verification,
  so the record is a faithful account of the server's work and **not yet a
  narrative of a round**. `browser-reported-log` has to answer it.
- **What a reader outside this repo needs in order to verify a chain.** The
  verification is a function in `server/src`, which is right for today and
  wrong for a third party. `log-anchor` is what makes the question real; until a
  hash is on chain there is nobody to verify for.

**Settled:** whether the checks go in the hash-chained log. They do — in the
server's own verification entry, with no event changed. See
`handoff/decisions.md`.

## Open decisions — never guessed in code or specs

The list is in `openspec/config.yaml` under "Open decisions" and that file is
authoritative. In short: the agents' starting look, whether paid agents leave by
themselves after delivery, how the villain's credentials are broken, and the
delivered service's exact content.

**UI specs do not exist yet.** Roadmap, Agent Card, delivery and the rest are
unwritten. Never invent layout or visuals; they get specified together, one
change at a time.
