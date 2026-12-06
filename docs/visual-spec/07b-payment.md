# 07b · Payment on the agent card

The agent card's Pay stops logging "pay requested" and makes a real payment: 0.25 EUDemo on Concordium testnet,
paid to the agent's registry wallet, through the existing server `/pay` route. After the chain confirms it, the
report is delivered automatically and the card says so. Reading the report on screen is the next change (10,
delivery panel); this change only gets it delivered and tells the player.

Everything here reuses what exists: `/pay`, `/payment-status`, `/delivery`, the ledger, the cap, the round runtime's
`payAgent` / `resolvePayment`, and the card's states from 07 (paying, payment pending, payment failed, paid).

## Scope of this change

- Wire the card's Pay to the round runtime's real `payAgent`, from the game page.
- Make the runtime's in-flight payment name the agent, so the card's per-agent paying state is driven by the runtime.
- Drive the card's paying, pending, failed and paid states from the real outcomes.
- Check again (pending) asks `/payment-status` through `resolvePayment`; it never pays.
- One explorer link, on the paid and pending states, to the real payment transaction.
- Show delivery progress on the paid card. No report viewer here.

Out of scope: the report viewer (10), wallet connect (08), the age lock (11), any change to the server's payment
rules, the ledger, the cap or the registry.

## Decisions (final)

1. **No invented progress.** `/pay` is one call that returns when the chain has been read, so there are no real
   sub-steps to show. The paying state shows one honest line: **"Paying 0.25 EUDemo · waiting for the chain…"** with
   the blinking dot. The three step texts in 07 ("requesting the invoice…", "signing…", "confirming on chain…") are
   removed from the brief and the card. No server progress reporting is added.
2. **One explorer link, to the real payment.** A small helper turns a transaction hash into
   `https://ccdexplorer.io/testnet/transaction/<hash>`, in one place, with tests. The paid state shows
   **"View payment ↗"** (opens in a new tab, `rel="noopener noreferrer"`); the pending state shows the same link,
   since a pending answer carries the hash. Check rows stay without links (07).
3. **Pending is never a failure.** A submitted but unconfirmed payment shows PAYMENT PENDING, "Payment sent, waiting
   for the chain to confirm it.", the link and **Check again**. Check again calls `resolvePayment` (`/payment-status`)
   and never pays. Send away is not offered while a payment is pending, so a player can't walk away from money in
   flight.
4. **Retry only when nothing can have moved.** A failure where nothing was signed or the chain rejected it shows
   "Payment failed: {reason}. You can try again." and **Retry · 0.25 EUDemo**, if the server's rules allow another
   attempt for that order. A failure that "may still have moved value" (the server's unknown outcome) never offers
   Retry: it shows the reason and **Check again** instead, like pending. If the browser can't tell the two apart
   today because it collapses unknown into failed, keep the distinction through to the card.
5. **The runtime names the agent being paid.** `InFlight.paying` changes from a boolean to the paying agent's id (or
   none). The card's paying state comes from that, so only the paid agent's card shows PAYING. This settles the
   obligation already on the books.
6. **Delivery is automatic and shown on the paid card.** After the payment is confirmed the runtime asks for
   delivery itself (as today). The paid card's done line follows the order:
   - while delivering: "Paid · getting your report…" with the blinking dot
   - delivered: "Paid · report delivered" (the viewer comes in 10)
   - delivery failed: "Paid · the report hasn't arrived yet." and **Try again** (the runtime's delivery retry). It
     never says or implies the payment failed.
7. **One payment per round, as today.** Pay is offered only on a passed agent, once. After paid, Pay is gone; Send
   away stays. The villain's 0.10 offer never reaches payment (Pay is blocked after a fail, and the server
   re-checks the verdict anyway).
8. **No new spending switch in the game page.** A payment happens only when the player presses Pay on a passed
   agent. The server's existing guards stay as they are: the required cap, exact price, balance check, ledger, one
   payment per round. Automated tests never pay; the live tests stay behind `VG_ALLOW_LIVE_PAYMENT=yes`.
9. **What ends a round is unchanged.** Report what ends a round today. If it would hide the paid card before the
   player can read "report delivered", say so in the proposal rather than changing it.

## Card states (replaces the paying rows of the 07 state table)

| State                               | Pill                   | Body                                                                              | Buttons                                         |
| ----------------------------------- | ---------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Paying**                          | PAYING, amber          | rows, facts, "Paying 0.25 EUDemo · waiting for the chain…" with blinking dot      | **Paying…** disabled                            |
| **Payment pending**                 | PAYMENT PENDING, amber | rows, facts, "Payment sent, waiting for the chain to confirm it.", View payment ↗ | **Check again**                                 |
| **Payment failed** (nothing moved)  | VERIFIED, green        | rows, facts, "Payment failed: {reason}. You can try again."                       | **Retry · 0.25 EUDemo** (if allowed), Send away |
| **Payment unsure** (may have moved) | PAYMENT PENDING, amber | rows, facts, "{reason}. Check again before paying again."                         | **Check again**                                 |
| **Paid · delivering**               | PAID, green            | rows, facts, "Paid · getting your report…", View payment ↗                        | Send away                                       |
| **Paid · delivered**                | PAID, green            | rows, facts, "Paid · report delivered", View payment ↗                            | Send away                                       |
| **Paid · delivery failed**          | PAID, green            | rows, facts, "Paid · the report hasn't arrived yet.", View payment ↗              | **Try again**, Send away                        |

The price shown is the agent's own offer (decision 14 of 07), formatted as in the service window. × hides in every
state.

## Requirements (MODIFIED on agent-card and round-runtime where they exist; ADDED otherwise)

### Requirement: Real payment from the card

Pressing Pay on a passed agent SHALL start one real payment of that agent's offer through the round runtime, and the
card SHALL show PAYING until the runtime reports an outcome.

#### Scenario: Pay the legit agent

- WHEN the player presses Pay 0.25 EUDemo on the passed legit agent
- THEN only that card shows PAYING with "Paying 0.25 EUDemo · waiting for the chain…", and Pay can't be pressed again

#### Scenario: Paid and delivered

- WHEN the chain confirms the payment
- THEN the card shows PAID, "Paid · getting your report…" and View payment ↗ linking to that transaction on
  ccdexplorer.io testnet; when the report arrives it reads "Paid · report delivered"

### Requirement: Pending is not a failure

A payment that was sent but not confirmed SHALL show PAYMENT PENDING with the transaction link and Check again, and
Check again SHALL only ask for the payment's status.

#### Scenario: Check again

- WHEN the player presses Check again on a pending payment
- THEN the runtime asks `/payment-status` for that order once, nothing is paid, and the card moves to paid, stays
  pending, or shows the failure the answer gives

#### Scenario: No walking away from money in flight

- WHEN a payment is paying or pending
- THEN Send away is not offered on that card

### Requirement: Retry only when nothing moved

Retry SHALL be offered only for a failure where no value can have moved and the server allows another attempt.

#### Scenario: Rejected payment

- WHEN the payment fails with nothing signed or the chain rejects it
- THEN the card shows the reason and Retry · 0.25 EUDemo

#### Scenario: Unsure payment

- WHEN the answer says value may still have moved
- THEN the card offers Check again and no Retry

### Requirement: The runtime names who is being paid

The runtime's in-flight state SHALL name the agent being paid, or none.

#### Scenario: Paying one of three

- WHEN the legit agent is being paid
- THEN the in-flight state names that agent, and the other two cards don't show PAYING

### Requirement: Delivery shown on the paid card

After a confirmed payment, the paid card SHALL follow the order's delivery and never suggest the payment failed.

#### Scenario: Delivery fails

- WHEN delivery fails after a confirmed payment
- THEN the card reads "Paid · the report hasn't arrived yet." with Try again, which asks for delivery again and
  never pays

### Requirement: Explorer link helper

One helper SHALL build `https://ccdexplorer.io/testnet/transaction/<hash>` from a transaction hash and refuse
anything that isn't a hash.

#### Scenario: Bad input

- WHEN the helper gets an empty or malformed hash
- THEN it returns no link, and the card shows no link rather than a broken one

## Tests without a browser (none of them pay)

- The explorer helper: a real-shaped hash, empty, malformed, no other host.
- The card's view model for every row of the table above, including payment unsure vs payment failed.
- The runtime with its real rules and stand-in ports: pay names the agent in flight; paid → delivery asked once;
  pending → Check again asks status once and never pays; unsure → no Retry; delivery failed → Try again asks delivery,
  never pays; one payment per round.
- The page flow, as far as it can be driven without a browser (the obligation from 07): Verify → Pay → paid →
  delivered on the legit agent; Pay blocked on the other two.

## How to check the rebuild (by hand) — spends 0.25 EUDemo

Before: the three processes running (`npm run dev:server`, `npm run dev:web`, `npm run dev:agent`); the server's
payment settings present (report by name and status only); the player account holding at least 0.25 EUDemo and the
facilitator some CCD. Note both balances.

1. Gate → Market data report → wait for the three robots. Verify the legit agent (0.25 one that passes).
2. Press **Pay 0.25 EUDemo**. Only its card shows PAYING with the one honest line. The other cards don't change.
3. It turns PAID with "getting your report…", then "report delivered". **View payment ↗** opens the transaction on
   ccdexplorer.io testnet, showing 0.25 EUDemo to the agent's wallet.
4. Pay is gone; Send away still works. The player's EUDemo went down by exactly 0.25.
5. Verify the villain and the stranger: Pay stays blocked on both.
6. Start a new round: Pay works again for that round only.

Owed for the video run unless easy to force now: pending and Check again, payment failed and Retry, delivery failed
and Try again.
