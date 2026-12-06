# Proposal

## Why

The agent card can ask the chain who an agent is, but its Pay button only logs
"pay requested". Everything a real payment needs already exists and has been
used by hand from the dev harness — `/pay`, `/payment-status`, `/delivery`, the
ledger, the cap, the runtime's `payAgent` and `resolvePayment` — so what is
missing is the wiring from the player's press to it, and the card states that
report what came back. This is the last step between a player and a round they
can play end to end.

`docs/visual-spec/07b-payment.md` is the authority for every text and state
below.

## What Changes

- Pay on a passed agent starts one real payment of that agent's own offer
  through the round runtime, from the game page.
- The runtime's in-flight payment names the agent being paid instead of saying
  only that one is running, so only the paid agent's card shows PAYING. This
  discharges the obligation carried since `agents`.
- The card's paying, pending, failed and paid states are driven by the real
  outcomes rather than being reachable only from a test.
- Check again on a pending payment asks `/payment-status` through
  `resolvePayment` and never pays.
- One explorer link, on the paid and pending states, to the real payment
  transaction.
- The paid card follows its order's delivery and never suggests the payment
  failed.
- **A failure stops claiming that no value moved when it cannot know that.**
  Today the browser collapses the server's `refused` and `unknown` outcomes into
  one `failed`, so the only thing separating "nothing was signed" from "this may
  still have moved value" is a suffix on a reason string. That contradicts
  `payment`'s own requirement that a failure means no value moved, and it is
  what decides whether Retry may be offered — so the distinction is carried in
  the outcome's shape instead.
- The three invented paying step texts are removed from
  `docs/visual-spec/07-agent-card.md` and never built.

Out of scope, and unchanged: the report viewer (brief 10), wallet connect (08),
the age lock (11), and every server-side payment rule — the cap, the exact-price
check, the balance check, the ledger and one payment per order.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-card`: Pay starts a real payment rather than reporting one; the payment
  states are driven by real outcomes and gain the delivery and explorer-link
  behaviour; Send away stays hidden while a payment is unresolved, not only
  while one is running.
- `round-runtime`: what is in flight names the agent being paid, rather than
  reporting only that a payment is running.
- `payment`: a payment reports a fourth outcome for an answer that cannot say
  whether value moved, so a failure keeps meaning that none did.

## Impact

- `web/src/ui/` — the card's view model, its texts and states, and the card
  flow.
- `web/src/game/payment.ts`, `web/src/services/payment.ts`,
  `packages/shared-types/src/payment.ts` — the fourth outcome and the end of the
  collapse.
- `web/src/game/round-runtime.ts`, `web/src/services/round-runtime.ts` —
  `InFlight.paying` becomes the paying agent or none.
- `web/src/game-page.ts` — the Pay, Check again, Retry and Try again wiring, and
  the first place the page reads what is in flight.
- `web/src/dev/round-page.ts` — its in-flight readout follows the new shape.
- `docs/visual-spec/07-agent-card.md` — the three step texts removed.
- **Spends 0.25 EUDemo once, by hand, at the end.** No automated test pays; the
  live checks stay behind `VG_ALLOW_LIVE_PAYMENT=yes` and are not run by
  `npm run check`.
