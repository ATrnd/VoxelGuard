# Proposal

## Why

A round can be paid for and cannot yet be received. The game core has had a
`DeliveryPort` since `orders`, and the only thing that has ever implemented it
is the stand-in in `web/src/dev/fake-services.ts`, which answers
`view-${order}` and `download-${order}` — two strings nothing reads. The agent,
meanwhile, produces a real report and hands it over the moment it is paid.
Between the two there is nothing: `server/src/http.ts` has no delivery route,
and `server/src/paying.ts:142` throws the report away.

That last line is the whole of this change. The server already buys the report
over a real socket, and already receives it: `buy` returns
`{ outcome: 'paid', transaction, body }` and the server keeps only the
transaction. **The report that real money has already been spent on is
discarded on the line after it arrives.** Delivery is therefore not a second
purchase to arrange; it is keeping what was bought and handing it on.

This is also the one change that can close the two things owed to it in
`docs/handoff/obligations.md`. A payment has never been made _through_ the
agent over a real socket, because the x402 client scheme needs a node to read
the payer's nonce before it can sign, so no test can do it. And the order
parameter the server now sends is asserted only in `server/src/paying.test.ts`.
Both are exercised for the first time by the by-hand browser round at the end
of this change, which is the only place either can happen.

## This is the second of two changes

`merchant-agent` built the seller: its own process, its own port, its own
price, its own payment check against the chain. It deliberately stopped at the
seam, and recorded why in its own `tasks.md` 7.3 — the paid handover needs a
browser and a real node, so it could not be finished in tests. This change is
that half: the delivery port through the server to the agent, the dev page's
view and download, and a round that ends in a real report.

## What Changes

- **The server keeps the report it bought.** The buy seam widens to carry the
  agent's answer rather than only its transaction, the answer is read into a
  report value or refused as one, and the report is written to a durable store
  beside the server, keyed by order. Durable rather than in memory because
  re-obtaining a lost report costs money: the agent sells nothing for free, so
  a report dropped on a restart is 0.25 EUDemo gone.
- **A refusal comes to mean "nothing was signed", and nothing else.** Today
  `payer.buy` maps every non-200 to `refused`, and `refused` is the one stage
  the ledger lets an order be attempted again from. The agent settles before it
  delivers, so an agent that takes the money and then cannot deliver is
  recorded here as never having been paid — and the next attempt pays twice.
  After the signature has been sent, every answer becomes `pending` and is
  resolved against the chain by `/payment-status`. Server side only; the agent
  is untouched.
- **The server answers a delivery.** `POST /delivery` carries only the order
  and answers either the delivery — a reference plus a handle to view and a
  handle to download — or a failure with a reason. Two new `GET` routes serve
  the two forms the report already comes in: the readable one to view, the
  keepable one to download.
- **The handles are relative, and the browser resolves them.** The server never
  has to know its own public address, so no new setting and no second half of
  an agreement to keep in step with `VITE_SERVER_URL`.
- **Delivery's answer becomes a shared type.** This closes the third item under
  "Owed work" in `docs/handoff/obligations.md`: the browser and the server
  start agreeing about a delivery in the compiler rather than by inspection.
- **The browser gets its first real `DeliveryPort`**, mirroring the payment
  port, plus a real-delivery switch on the dev harness that turns real payment
  on with it — a real delivery exists only for an order the server really
  bought.
- **The dev page views and downloads.** The readable form is shown as the text
  it is, unrendered; the keepable form is a real anchor the browser saves. A
  delivery that failed says why and can still be retried.
- **One live check, spending nothing**, that the agent really does sell at the
  URL the server builds; and **the by-hand browser round** that pays 0.25
  EUDemo for real and receives the real report.

## Capabilities

### New Capabilities

None. Every part of this change belongs to a capability that already exists,
which is itself the point: the port, the order's progression through delivered
and collected, the report and the seller were all specified before the wire
between them was built.

### Modified Capabilities

- `server-runtime`: that the server keeps the report it bought, that it answers
  a delivery for an order, that it serves the readable and the keepable form,
  and that a delivery request carries only the order.
- `x402-payment`: that a refusal means nothing was signed, and that every
  answer after the signature has been sent is pending rather than refused.
- `round-runtime`: that the runtime offers the delivery each delivered order
  arrived with, as runtime state no rule reads and nothing records.
- `shared-types`: that a delivery's answer is one of the shapes the browser and
  the server share.
- `dev-round-page`: that a real delivery can be switched on, and that a
  delivered report can be viewed and downloaded from the page.

Three absences are worth stating, because each looks like it should be a change
and is not:

- **`delivery` is not modified.** Its four requirements already say a delivery
  is asked for by order reference, reports either the delivery or a failure,
  carries a reference plus what the player needs to view and download it
  without the core interpreting any of it, and is plain recordable data. A real
  port is what finally _satisfies_ them; it does not alter them. If building
  this needs that spec changed, the port was designed wrong.
- **`merchant-agent` is not modified.** The agent is already complete and this
  change adds nothing to it and asks nothing new of it. It still states its own
  price, still reads the order from the query, still establishes its own
  payment on the chain, and still hands over one report per order byte for
  byte. The server's side of that conversation is what was missing.
- **`market-data-report` is not modified.** The report's contents were decided
  and approved in `merchant-agent`, and this change does not touch them. "The
  delivered service's exact content" stays off the table here: nothing new is
  put in the report, and the two forms the server serves are the two forms the
  report already comes in.

## Impact

- **Server:** a report store and a reader for the agent's answer, the buy seam
  widened, three routes added to `server/src/http.ts`, and the method and CORS
  tables extended to cover two `GET` paths.
- **Browser:** a real delivery port in `web/src/services/`, a switch and two
  controls on the dev harness.
- **Shared types:** a delivery entry, which is a type-only addition.
- **Settings:** none. The server already knows `AGENT_URL`, and relative
  handles mean nothing new needs configuring.
- **On disk:** `server/.reports/`, gitignored like `server/.payments.jsonl`.
- **Not in scope, and not guessed:** any player-facing UI. The dev harness is
  not the interface and says so in its own README. Whether a paid agent leaves
  by itself after delivery stays an open decision in `openspec/config.yaml` —
  this change neither sends an agent away nor keeps it.
