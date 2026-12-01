# Design

## Context

See `proposal.md` — Why. The one fact the whole design turns on is in
`server/src/paying.ts:142-146`:

```ts
const bought = await buy(payer, reportUrlFor(settings.agentUrl, order));

return bought.outcome === 'paid'
  ? ({ outcome: 'submitted', transaction: bought.transaction } as const)
  : ({ outcome: 'refused', reason: bought.reason } as const);
```

`buy` returns `{ outcome: 'paid'; transaction: string; body: unknown }`
(`server/src/payer.ts:77-84`), and the agent's 200 is
`{ order, transaction, markdown, json }` (`agent/src/merchant.ts:203-208`).
The report already crosses the socket. The server already has it. It is thrown
away one line later.

## Goals / Non-Goals

**Goals:**

- The delivery port the game core has always had, implemented for real, from
  the browser through the server to the agent.
- The dev page can view and download the real report.
- A by-hand browser round that pays 0.25 EUDemo for real and receives the real
  report, closing both items under "Owed to `agent-delivery`" in
  `docs/handoff/obligations.md`.
- Delivery's answer shared in the compiler, closing the third owed item.

**Non-Goals:**

- Any player-facing UI. No layout, no visuals, no stylesheet; the dev harness
  is a harness and its own README says what it is not.
- Deciding whether a paid agent leaves by itself after delivery. That is an
  open decision in `openspec/config.yaml` and stays one.
- Changing the report. Its contents were decided and approved in
  `merchant-agent`; this change serves the two forms it already comes in.
- Making the order survive a page reload. Still owed, still not here.
- Asking the agent for a report a second time. See the limitation below.

## Decisions

### Delivery is keeping what was bought, not buying again

The alternative was to make delivery its own exchange with the agent: the
browser asks the server, the server asks the agent, the agent hands the report
over again. Its appeal is symmetry — delivery would reach the agent at delivery
time, which is what "the delivery port through the server to the agent" sounds
like it should mean.

It cannot be done without either spending twice or weakening the agent. The
agent sells `/report` at a price and answers an unpaid `GET` with a `402`
(`agent/src/merchant.ts:100-159`); a second fetch is a second purchase. Making
it free for an already-paid order would mean the agent taking a transaction
hash from its caller, and `merchant-agent`'s sixth requirement is that "a
request names the order, and nothing that decides anything". A hash is not
quite an assertion — the chain would still decide — but it is a new input on
the one path that parts with the goods, and the existing
one-report-per-order store (`agent/src/report-store.ts`) exists precisely so
the bytes are already pinned.

So the agent is reached exactly once, at payment time, which is also the only
moment a payment can be made at all. Delivery is the server handing on what
that purchase produced. This is why no part of this change touches the agent.

_Alternative considered:_ keeping the report in the browser, returned straight
out of `/pay`. Rejected because the game core's `DeliveryPort` is asked
separately and later, on purpose (`round-runtime` — "verifying, paying and
delivering are asked for and answered later"), and because a report that lives
only in a tab is lost by the reload that orders already do not survive.

### The signature leaving is the line between refused and pending

**Decided while reviewing this plan, and not anticipated by it.** The first
draft carried this as a risk to be probed and left alone. It is worse than a
mis-recorded row, so it is fixed here, on the server side only.

`payer.buy` maps every non-200 to `refused` (`server/src/payer.ts:190-201`),
and `refused` means "never submitted at all" — `ledger.ts:39-41` says so, and
`BLOCKING` (`ledger.ts:64`) leaves `refused` out, so **a refused record
permits another attempt**. The agent settles before it delivers and attaches
the settlement headers to its own refusal (`agent/src/merchant.ts:180-194`), so
an agent that takes the money and then cannot deliver is recorded by this
server as never having been paid — and the next attempt pays again. The one
thing the ledger exists to prevent.

So the dividing line is the signature leaving, not the status code:

- **Before anything is signed** — nothing listening, no demand, an undecodable
  demand, a demand the spend controls refuse — stays `refused`. No value can
  have moved, and another attempt is safe and correct.
- **After the signature has been sent** — any non-200, a 200 carrying no
  transaction, or no answer arriving at all — is `pending`. The money may have
  moved, so it is resolved against the chain by `/payment-status` rather than
  guessed at here.

This is a conformance fix as much as a change: `x402-payment` already requires
that "a failure is never merely the absence of an answer", and mapping a
missing answer to a refusal was exactly that.

The transaction is read out of the `PAYMENT-RESPONSE` header even on a non-200,
because the agent attaches it, which makes the pending resolvable the ordinary
way. When no transaction can be recovered, the pending is recorded without one
and the order is stuck rather than retried — `outcomeForRecord` already answers
"not known" for that case, and `pending-unknown` already blocks another
attempt. A stuck order beats a double payment, which is the ledger's own rule.

_Alternative considered:_ confirming the recovered transaction against the
chain inside `buy`, so a settled-but-undelivered purchase could be reported
`paid` immediately. Rejected because `buy`'s job is to hand money over, not to
read the chain — `payment.ts` already confirms after submitting, and
`/payment-status` already resolves what it leaves pending. Teaching a second
place to confirm would be two answers to one question.

### The report store is on disk, because losing one costs money

The payment ledger is deliberately not the place for it — `server/src/ledger.ts`
says so in its own docstring, and it is a ledger of money, not of goods. So
delivery gets its own store beside it: `server/.reports/`, one file per order,
mirroring the agent's `agent/.reports` rather than inventing a second shape.

In memory would have been less code, and is wrong. The agent sells nothing for
free, so a report dropped on a restart is 0.25 EUDemo that has to be spent
again to get back, and the payment ledger would correctly refuse to spend it —
`blocksAnotherAttempt` treats `settled` as blocking, so the order would be
stuck bought and undeliverable. Durable is the only honest option.

The path follows `LEDGER_PATH`'s hard-won rule (`server/src/paying.ts:68-82`):
absolute, derived from the module's own location, so running from `src/` and
from `dist/` agree and no working directory can move it.

### Writing the report cannot turn a payment into a failure

The order of events inside one purchase is: settle, receive the report, keep
the report, confirm on the chain, answer the browser. If keeping it fails, the
money has already moved. The payment outcome must therefore stay exactly what
it would have been — saying "failed" because a file would not open is a claim
about money made on the strength of a disk, which is the same mistake
`ledger.ts` already refuses to make in the other direction.

The loss surfaces where it belongs: the delivery for that order fails, with a
reason that distinguishes "the report was not kept" from "nothing was ever
bought". The player's money is accounted for and the goods are visibly
outstanding, which is a true description of the situation.

### The handles are relative, and the services layer resolves them

A delivery carries `viewHandle` and `downloadHandle`, both opaque text the game
core may not interpret (`web/src/game/delivery.ts:17-24`). They have to end up
as something a browser can open.

Building absolute URLs on the server would mean the server knowing its own
public address — a new setting, and a new second half of an agreement to keep
in step with `VITE_SERVER_URL`, which `.env.example:162-165` already describes
as "two halves of one agreement" for the one pair that exists. One such pair is
enough.

So the server answers relative handles and the delivery port resolves them
against the `serverUrl` it already has, before handing the delivery to the core.
The core still treats the result as opaque; the resolving happens in
`services`, which is the layer that knows where the server is. Nothing new is
configured, and a wrong address fails in one place rather than two.

**Refined while writing the shared type (§2).** The wire's fields are named
`viewPath` and `downloadPath`, not `viewHandle` and `downloadHandle`. Once the
server answers relative and the caller resolves, the wire shape and the game's
`Delivery` are two genuinely different things rather than one shape copied
across a boundary — so the names say which is which, and `ServedDelivery` and
`Delivery` cannot be mistaken for each other. It also matches how
`PaymentOutcome` and the game's `PaymentResult` already relate: two types, with
the mapping in `services`.

### The delivery's reference is the order, not the transaction

`deliveryRef` has to be something, and the choice is between minting an
identifier and using one that exists.

**Reversed while building §3.** This plan first said the transaction hash, on
the grounds that it is already unique per order, already the proof of purchase,
and needs no generator. Building the two `GET` routes showed what that costs.
The routes are addressed by the delivery's own reference, so a reference that
is not the order means the server has to map reference back to order on every
view — which means storing the transaction next to the report and then scanning
`.reports/` to find the file whose transaction matches. A directory scan on the
path that serves paid goods, to recover something the server already knew.

The order reference does the job with none of that. The report is one per
order, so the order *is* the delivery's identity; the file is found directly;
and §1 needs no reopening, because `keepReport` does not have to be told the
transaction. The transaction is not lost to the player either — the payment
outcome already carries it, which is also why repeating it here added nothing
they did not have.

**What this gives up, and why it is acceptable here.** The reference becomes
guessable: anyone who can name an order can fetch its report. The server
listens on loopback only, answers one origin, and serves one player, so there
is nobody to guess against today. **If it ever serves more than one person the
reference has to become unguessable** — most simply by minting one and keeping
it beside the report. Recorded rather than discovered later.

### The two forms are the two the report already has

`agent/src/report.ts:43-48` is `{ markdown: string; json: string }`, documented
as "the readable form, for `viewHandle`" and "the data form, for
`downloadHandle`. Already serialised." Those comments were written for a seam
that did not exist yet; this change is where they come true. `view` serves the
markdown as text, `download` serves the json with a `content-disposition`
naming it after the order.

The disposition header is load-bearing rather than decorative: the handle is
cross-origin from the dev page (5173 to 8787), and a cross-origin `href` makes
the `download` attribute inert, so the server's header is the only thing that
makes the browser save rather than display. The page uses a real anchor anyway,
because what needs proving is the handle, not the page's ability to assemble a
blob from bytes it already has.

### The handles are runtime state, not something the delivery event records

**Discovered while building §5, and not anticipated by this plan.** The page
needs the two handles, and it turned out nothing gave them to it: the game
core's `delivery-received` event carries only `deliveryRef`, and the order
book's `delivered` status carries only that too, so
`services/round-runtime.ts` was dropping `viewHandle` and `downloadHandle` on
the floor the moment the port answered.

The obvious fix — widen the event and the order status to carry them — is the
wrong one, and the reason is the log. Those events are what the hash-chained
log will keep. By the time a handle exists the service layer has resolved it
into an address on *this machine*, so recording it would write
`http://127.0.0.1:8787/...` into the game's history: neither part of what
happened nor anything a later reader could use, once per delivery, in a
tamper-evident log.

So the handles join the findings and the unresolved payments as **runtime
state** — `RoundRuntime.deliveries()`, a map from order to delivery, kept by
the service layer. Those two already exist for exactly this shape of thing and
`game/round-runtime.ts` already explains the rule: derived from a service's
answer, useful to a screen, read by no rule, never recorded as an event. A
delivery is kept only when the rules accepted its arrival, so a screen can
never offer a report the order book disagrees was delivered; and unlike the
findings it is never cleared, because an order outlives its round and can still
be read afterwards.

The order book keeps the reference and nothing else, which is right: the
reference is opaque and means something to the game, while the handles are
plumbing that happens to be useful for as long as this process is running.

### The page shows the markdown unrendered

No markdown renderer, no stylesheet, no layout. The harness has none of those
and acquiring them would be inventing UI. The readable form goes on the page as
the text it is, in the same `<pre>` register the rest of the harness uses. What
is being proven is that the real bytes arrived from the real agent through the
real server — and unrendered text proves that better than rendered text, which
can hide a truncation inside a heading.

### Real delivery implies real payment

The harness's existing switches couple in one direction already: real payment
implies real verification (`web/src/dev/round-session.ts:447,457`). Real
delivery extends the chain for the same reason — the server can only deliver an
order it actually bought, so a real delivery over a stood-in payment would ask
after an order the server has never heard of and get a failure every time. That
is a confusing way to present a misconfiguration, so the switch does the
obvious thing instead.

## Risks / Trade-offs

- **An order can now get stuck where it used to be retried.** The dividing
  line above is deliberately conservative: a non-200 after the signature went
  out is pending even when no value moved, and a pending with no recoverable
  transaction blocks another attempt for that order forever. The clearest case
  is a signature the facilitator declines, which is answered `402` a second
  time and provably settles nothing. That order is now stuck rather than
  retryable. Accepted on purpose — the alternative is reading intent out of a
  status code on the one path where being wrong costs real money twice — but it
  is a behaviour change, not a free fix, and the by-hand round in section 6
  should be read with it in mind.
- **A pending payment yields no report.** If the chain does not confirm within
  the deadline, the agent's own check refuses and there is no report to keep;
  when `/payment-status` later resolves the payment to settled, delivery still
  has nothing. Retry will fail the same way, because the only way to get the
  report is to ask the agent, which costs money. This is the known cost of the
  first decision above, and it is a real limitation rather than a bug: it is
  named in the tasks, surfaced to the player as a delivery failure with a
  distinguishable reason, and carried forward as owed work.
- **The report store grows and nothing prunes it.** One file per paid order, on
  a testnet, bought by hand. Not worth a policy yet; worth not pretending it is
  solved.
- **Two more duplicated literals.** The delivery routes join `/report` and
  `order` as vocabulary the two halves agree on without a shared constant,
  because `shared-types` ships no JavaScript. The browser's half is now
  type-checked against the server's answer, which is the part that was
  previously unguarded; the path strings stay loud in the same way the existing
  ones do — a wrong one is a `404`, not a quiet wrong answer.

## Migration Plan

Nothing to migrate. No stored data changes shape, no settings are added or
renamed, and `server/.reports/` starts empty — an order bought before this
change has no report kept for it and its delivery fails with "nothing is held
for that order", which is true.

The stood-in delivery stays exactly as it is. Every round that does not switch
the real delivery on behaves identically, which is what keeps the 1002 existing
tests meaningful and keeps a round playable with no server running.

## Open Questions

None blocking. One thing is deliberately left for later and recorded as owed
work rather than decided here: how a report is obtained for a payment that
resolved out of pending, which needs the agent asked a second time and so
cannot be settled on the server side alone.
