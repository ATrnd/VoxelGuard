# Design

## Context

`docs/visual-spec/07b-payment.md` is the authority for every text and state.
The server side is finished and has been exercised by hand: a real EUDemo
payment has gone out from the dev harness, been confirmed by re-reading the
chain, and the report it bought has been viewed and downloaded. What this change
adds is the player's half — a press on the card reaching `payAgent`, and the
outcomes reaching the card.

Three facts about the existing code shaped the plan more than the brief did.

**`/pay` is one call.** It returns only after the server has checked its ledger,
re-established the badge verdict, asked the registry for the payee wallet,
checked the price, cap and balance, written the ledger, run the whole x402 round
trip against the agent, and read the chain up to five times. Nothing reports
progress through it, and nothing can without the server learning to.

**The browser throws away the one distinction the card needs.**
`web/src/services/payment.ts:128-135` maps the server's five outcomes onto the
core's three: `failed` and `refused` become `failed`, and `unknown` becomes
`failed` with `"; it may still have moved value"` appended to the reason. So the
only thing in the browser that separates "nothing was signed" from "this may
have moved your money" is a suffix on a string.

**Payment is the one place the page reads nothing.** `web/src/game-page.ts`
never calls `inFlight()`; `payRequested` only logs. The page's wiring is
asserted by reading it as text, which is where both of `agent-card`'s by-hand
bugs hid.

## Goals / Non-Goals

**Goals.** A real payment from the card; the card's five payment states driven
by real outcomes; Check again and Retry doing exactly and only what they say;
one explorer link; the paid card following its delivery; the in-flight payment
naming its agent.

**Non-Goals.** The report viewer (brief 10). Any change to the server's payment
rules, the ledger, the cap, the registry or the x402 flow. Any new spending
switch. Progress reporting from the server. Automated tests that pay.

## Decisions

### 1. No invented progress, and the brief's own step texts go

`07-agent-card.md` lines 189-190 promised three step texts — "requesting the
invoice…", "signing…", "confirming on chain…" — and said "the payment change
maps the real steps onto them". There are no real steps to map. They were never
built: the strings appear nowhere in `openspec/` or `src/`, so removing them
from the brief costs nothing and prevents the next reader implementing a
progress bar over a single `await`. The paying state shows one honest line.

Showing them anyway would mean either animating three texts on a timer, which
is a lie about what the software knows, or teaching the server to report
progress, which is out of scope and buys a player nothing they can act on.

### 2. The unsure outcome is a fourth outcome, not a reason string

Decision 4 of the brief needs Retry offered only when nothing can have moved,
and says to keep the distinction through to the card if the browser is losing
it. It is losing it, and the fix belongs in the shape rather than the wording:
matching `"; it may still have moved value"` as a substring would make a
player-facing safety rule depend on a sentence somebody might reword.

**It also fixes a contradiction already in the specs.** `payment`'s own
requirement says "A failure SHALL mean no value moved", and today a collapsed
`unknown` is a failure that cannot say that. So this is not a new rule; it is
the existing rule being kept.

`refused` stays collapsed into `failed` — a refusal genuinely means nothing was
signed, which is what `failed` asserts, and `x402-payment` requires exactly
that.

### 3. Which answers can actually reach each state

Traced rather than assumed, and it changes what the by-hand check can hope for:

| outcome   | reaches the browser from       | ledger stage     | another attempt |
| --------- | ------------------------------ | ---------------- | --------------- |
| `paid`    | `/pay`, `/payment-status`      | `settled`        | blocked         |
| `pending` | `/pay`, `/payment-status`      | `pending-unknown`| blocked         |
| `failed`  | `/pay` (chain rejected it)     | `rejected`       | allowed         |
| `refused` | `/pay` (any guard refused)     | `refused`, or none written | allowed |
| `unknown` | **`/payment-status` only**     | unchanged        | blocked         |

So **the payment unsure state is not reachable by pressing Pay** — only by
pressing Check again on a pending payment whose record the server can no longer
read or resolve. The state is still built and pinned by test, because the
outcome exists and a card that met it without a state would show nothing; but
the by-hand check cannot force it, and the proposal says so rather than
promising it.

### 4. "If the server allows another attempt" never bites

The brief offers Retry "if the server's rules allow another attempt for that
order". It always does, because a retry is not another attempt at that order:
`round-runtime` requires a reference minted per attempt, so Retry mints a new
one and the ledger — which is keyed by order — has never seen it. The round's
rules agree: `round-progression` says a payment that did not go through is not
the round's payment, so one-payment-per-round does not count a failure.

The card therefore decides Retry from the outcome alone. That is simpler than
the brief implies and is recorded here so nobody adds a server question for it.

### 5. `InFlight.paying` becomes the agent or none

`paying: boolean` → the paying agent's id or none. The blast radius is three
production files: the guard, the set and clear, and the readout in
`web/src/services/round-runtime.ts`; the dev page's one readout line; and the
type itself. `web/src/game-page.ts` reads it nowhere today and must start.

The guard stays "one payment at a time" and keeps refusing
`payment-already-running` — naming the agent does not license a second payment,
and a scenario pins that.

### 6. Delivery is followed through the order, not the payment

The runtime already asks for delivery itself after a confirmed payment, and
delivery events go only to the orders. So the paid card reads the order's own
delivery state, which is why a delivery failure can never touch the payment
pill. Try again calls the runtime's existing delivery retry.

### 7. The page's wiring is lifted out far enough to be driven in a test

`web/src/game-page.ts` cannot be instantiated — it calls
`document.querySelector` at module scope and builds a real renderer — and both
of `agent-card`'s by-hand bugs lived in that gap. `handoff/next.md` schedules
the full extraction *after* this change, deliberately, because that change edits
this wiring and moving it twice is the expensive order.

This change does the part it cannot avoid: the pay, check-again, retry and
try-again wiring is written so that `web/src/agent-card-round.test.ts` can drive
Verify → Pay → paid → delivered against the real round runtime and the real card
flow, with only the four ports stood in. That test already exists and already
stands in `payment.pay` as a rejection with the comment that it must never pay;
it gains a stand-in that answers instead. The full extraction stays scheduled.

## Risks / Trade-offs

- **The by-hand check spends 0.25 EUDemo and cannot be undone.** Mitigated by
  taking the free pre-check first against the stand-ins, exactly as the round on
  2026-12-02 did to rule out a stale tab before anything was signed.
- **A stand-in that answers is a new chance to be wrong about the real thing.**
  This project has been bitten twice — a villain that verified as legit, and a
  decimal amount sent where atomic units were wanted — which is why the by-hand
  step is the last task and not an optional one.
- **Pending, failed and unsure may not be forcible by hand.** A testnet will not
  reject a well-formed payment on request. Those three are held by test and go
  to the video run's owed list if the round cannot reach them, which the brief
  already anticipates.
- **Widening `PaymentResult` may produce no compile errors.** This has happened
  here before: widening it to three cases gave zero errors because the one
  consumer was an `if`/`else` that compiled. The task that widens it carries a
  `switch` with a `never` default, and is probed by removing a case.

## Open Questions

- **Whether a round ending would hide the paid card before it can be read.** It
  would: a finish calls `flow.reset()`, which hides the card and clears its
  phase on the same tick. It cannot happen today — the real page never ends a
  round, only the dev harness does — so decision 9 of the brief stands and
  nothing here changes it. Recorded for the change that gives the page a way to
  finish a round, which will have to sequence the two.
- **Whether the paid-state explorer link needs its own decided entry.**
  `agent-card` decided that check rows carry no link, reasoning that a
  verification submits no transaction and the one explorer shape this repo holds
  addresses a transaction. A payment does submit one, so this is the case that
  reasoning left open rather than closed — but the shape exists only as prose in
  two documents and has never been built. Proposed as decided by the brief
  (decision 2); flagged here in case it should go on the list instead.
