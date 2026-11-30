# Design

## Context

See `proposal.md` — Why. What already exists and shapes this:

- **The merchant is already a module, already parameterised.**
  `server/src/merchant.ts` takes `{payTo, price, facilitatorUrl}` and holds no
  key. Moving it is a move, not a rewrite — and the thing it most wants (its own
  process) is what this change gives it.
- **`x402-payment` already demands three separate parties over HTTP**, and its
  test asserts each is addressable independently. The merchant moving out of the
  server makes that requirement literally rather than structurally true.
- **The delivery port is already opaque.** `DeliveryPort.collect(order)` answers
  with `{deliveryRef, viewHandle, downloadHandle}` or a failure with a reason,
  and the game core "treats every field as opaque text and never inspects it."
  Markdown and JSON land on those two handles with no spec change — the reason
  that was specified opaquely is exactly this.
- **The payee pattern exists.** `payee.ts` asks the registry for an agent's
  payment wallet by token id, answering wallet / no wallet / outage as a value.
  The agent needs the same question about *itself*, which is the same code with
  a different token id.
- **The chain seam exists.** `chain.ts` wraps the node behind one interface that
  never throws and owns its deadline, with `settlement` and `holding` already on
  it. The agent needs the same shape for its own reads.
- **The ledger is the precedent for the report store** — append-only, dull
  format, absolute path derived from the module's own URL, git-ignored. That path
  lesson was learned the hard way and should not be re-learned.

## Goals / Non-Goals

**Goals:**

- The agent is a party the game cannot talk into anything: its own price, its
  own payment check, its own wallet from the registry.
- A report whose every figure a reader can verify against the chain.
- A report that cannot change or duplicate once produced.
- An AI summary that can fail freely and never costs a delivery.

**Non-Goals:**

- Delivery wiring, the dev page, and an end-to-end round — change 2.
- The hash-chained log, refunds, UI design.
- Any change to the Agent Card, its gist, or the agent's on-chain identity.
- Making the agent hold a key, now or later.

## Decisions

### What the report contains, and why these figures

Checked against the pinned `@concordium/web-sdk@12.1.0` rather than chosen from
memory. Every figure below is one read-only call:

| figure | from |
| --- | --- |
| chain height, finalized height | `getConsensusStatus()` → `bestBlockHeight`, `lastFinalizedBlockHeight` |
| the block each figure was read at | `getConsensusStatus()` → `bestBlock`, `lastFinalizedBlock` |
| block time | `getBlockInfo(hash)` → `blockSlotTime` |
| transactions, size, energy per block | `getBlockInfo(hash)` → `transactionCount`, `transactionsSize`, `transactionEnergyCost` |
| transactions per block, average | `getConsensusStatus()` → `transactionsPerBlockEMA` |
| finalizations so far | `getConsensusStatus()` → `finalizationCount` |
| EUDemo supply, decimals, flags | `getTokenInfo('EUDemo')` → `totalSupply`, `decimals`, decoded `moduleState` |
| the recent window | `getBlocksAtHeight(h)` walked back N heights, each via `getBlockInfo` |

The window is the one genuinely arbitrary number. It should be small — tens of
blocks, not thousands — because every block is a round trip and the report is
produced while a player waits. Its width goes *in* the report, so a reader
knows what "recent" meant.

### What the probe disproved, and the contents as approved

The table above was checked for *availability* against the SDK but not for
*value*. A live probe against testnet (task 4.0, 2026-11-29) found **six of
those figures read zero**, every time:

- `transactionCount`, `transactionsSize` and `transactionEnergyCost` are `0` on
  every block in a twenty-block window, and so are their window totals.
- `transactionsPerBlockEMA` reads `2.339593971980751e-28` — worse than zero,
  because it renders as scientific-notation noise in a document a person is
  meant to read.

Testnet is simply idle. A report built from that list is a page of zeros, which
to a non-expert reader is indistinguishable from broken software. This is
exactly the risk recorded below as "a product decision wearing a technical hat",
and it was only visible by reading the real chain.

**Approved contents**, in order: **Your purchase** (the order, the amount, the
transaction, the block it was finalized in, and the wallet it went to — every
one of them a fact the agent *established* for itself, not one it was told);
then **EUDemo**, which is the richest section and the token the player just paid
with — supply, decimals, and the five module flags; then **the chain** as scale
and credibility — heights, the finalization gap, finalization rounds, genesis,
protocol version; then **recent activity**, where the two figures that are *not*
zero replace the ones that are: seconds per block, and how many distinct
validators produced the window.

The zero row stays, worded "Testnet was quiet: no transactions in this window".
Omitting it would hide that the chain is idle, and the point of every figure
carrying its block is that a reader can check it — including this one.

**The window width question is answered by measurement, not by taste.** Read in
*parallel* the width is nearly free: flat at about 190 ms for widths one to
twenty, where serial reads cost about 100 ms per block. Width forty was refused
by the node with `UNAVAILABLE`. So twenty is comfortable, and the real
requirement is that the reads are **parallel and bounded** — an unbounded fan-out
over a wide window is how this starts failing against a node that is within its
rights to say no. A whole report measured 478 ms.

**`bigint` everywhere.** Heights, counts and supply are all `bigint` from the
SDK, and the project's own rule already applies: money and chain figures are
compared as `bigint` and carried as text, never as `number`. `JSON.stringify`
throws on a `bigint`, so the data form holds them as strings — which is also
what makes the "written down and read back is identical" requirement hold.

### The payment check is the agent's own, and it is the chain's answer

Three things must hold, read from the chain, not from the request: the
transaction is **finalized**; its EUDemo transfer went **to the agent's own
wallet**; and the amount is **at least the price**. The existing transaction
read gives the first and the transfer event gives the other two — the same
`TokenTransfer` event the live payment check already inspects.

The request carries the order and the transaction to check. It may carry *no*
assertion about the outcome — same discipline as `/verify` and `/pay`, and for
the same reason: an endpoint that can be told its own answer has no value.

_Alternative considered:_ trust the server's `/payment-status`. Rejected, and
not narrowly — the whole point of the agent being a separate party is that it
does not take the counterparty's word for whether it was paid. It would also be
circular: the server is the payer.

### The agent's wallet comes from the registry, not a setting

The agent asks the registry for the payment wallet of its own token id. A
setting would be a second source of truth for where it gets paid, and the two
could drift — at which point the agent either rejects payments that were
correct, or accepts payments to an address it no longer controls. Neither is
recoverable by reading the code.

This costs a registry round trip per payment check, cached for the process's
life at most. The registry already answers in ~1s, and it is the same call
`payee.ts` makes.

### One report per order means pinning the bytes, not the figures

"The same report" is stronger than "the same figures": the markdown must be
byte-identical too, or a reader comparing two downloads sees a diff. So the
**produced report is stored**, both forms, and a second ask returns the stored
bytes without touching the chain.

That is also the only way the free-retry rule in `orders` stays honest: a retry
exists so a *failed delivery* can be re-attempted, not so a player can re-roll
the numbers. A report produced at height H says height H forever.

The store follows the ledger exactly: one directory, absolute path derived from
the module's own URL — **not** cwd-relative, which put the ledger in
`server/server/` the first time — JSON per order, git-ignored.

### The Claude summary: on by configuration, off by default, never load-bearing

Checked against the live API docs on 2026-11-29 rather than written from memory.
**The model moved twice**: the plan was written against Opus 5, re-pointed at
Opus 5.5, and is now **Haiku 5.5**, for lower cost and faster delivery. Each
move changed the settings, and the current ones are not a carry-over of either
earlier set — Haiku 5.5's rules are in places the *opposite* of Opus 5.5's.

- **Model `claude-haiku-5-5`** (Claude Haiku 5.5, released 2026-10-07).
  Confirmed against its model page, not recalled. The right tier for this job:
  the task is two sentences about eight numbers a reader can already see, which
  is the archetypal "high-volume, latency-sensitive" case the model is built
  for — and the agent produces this while a player waits.
- **Adaptive thinking, by omitting the `thinking` field.** This is the one
  setting where Haiku 5.5 and Opus 5.5 genuinely differ and where copying the
  Opus answer would have been wrong in a new way:
  - On Opus 5.5, `thinking: {type: 'disabled'}` is a **400 at every effort
    level** — there was nothing to decide.
  - On Haiku 5.5 it is **accepted** at `low`, `medium` and `high` (400 only at
    `xhigh`/`max`). So disabling it is available, cheaper and faster.
  - **It is still not taken.** The docs name the hazard directly: Haiku 5.5
    "sometimes writes reasoning-like text in the reply that users see", and
    this "occurs more often **with thinking off or at `low` effort**". The
    remedy they give is adaptive thinking at `medium` effort. Reasoning
    narration in a player-facing report is a defect, so the cheap setting is
    refused on purpose — which also means the original Opus 5 concern about
    leaked reasoning was not obsolete after all; it just moved.
- **`effort: 'medium'`, set explicitly — and this is a change from the plan's
  `low`.** `medium` is also this model's default, but it is set rather than
  omitted so that a reader sees which level the summary runs at, and so a
  future default change cannot move it silently. `low` is the cheapest level
  and was the plan's choice, but it is named by the docs as one of the two
  conditions that make reasoning leak into visible text. The saving is not
  worth it: the model switch already buys roughly **forty times** the cost
  reduction that dropping an effort level could.
- **`max_tokens` around 2048, not the 512 the plan said.** Thinking counts
  toward `max_tokens` on this model, and the docs warn specifically that a
  budget sized for a no-thinking Haiku 4.5 request "can cut the reply off, so
  leave room for thinking". 512 was chosen when the summary was the only thing
  competing for that budget. A truncated summary is a worse outcome than a
  slightly larger ceiling, and the ceiling is not what is billed.
- **Never `budget_tokens`, `temperature`, `top_p` or `top_k`.** `budget_tokens`
  is a 400 on this model, and the other three are to be omitted.
- **Our own deadline**, same as everywhere else in this project: the SDK's
  client timeout is in **milliseconds** in TypeScript and defaults to 10
  minutes, which is far too long to hold a delivery. The per-request override
  (`{timeout: ms}`) is set *and* wrapped, because "the library has an option" is
  a weaker promise than "this function returns within the time". Unchanged by
  the model move.
- **A refusal is just another failure, and must not be retried.** This model can
  answer `200` with `stop_reason: 'refusal'`, so the code checks that *before*
  reading `content[0]`. Two things the docs settle that the earlier draft only
  reasoned about:
  - **Haiku 5.5 has no server-side fallback at all.** The plan declined the
    `fallbacks` parameter on the grounds that the plain report is a better
    fallback than another model. That reasoning still holds, and the option no
    longer exists, so there is nothing to decline.
  - **Re-sending a declined request "usually returns another refusal."** So a
    refusal maps straight onto the no-summary path with no retry. A retry would
    spend a second request and a second slice of the deadline to arrive at the
    same place.
- **The prompt must not ask for reasoning.** New, and specific to this model:
  a request that asks it to reproduce its internal reasoning in the response
  can be declined outright with `stop_details.category: 'reasoning_extraction'`.
  So the summary prompt asks for a plain reading of the figures and must never
  ask the model to explain, justify or show its working. The fix for such a
  refusal is to change the prompt, not to retry.
- **No prompt caching.** Re-confirmed for Haiku 5.5: the minimum cacheable
  prefix is 512 tokens and this prompt is smaller, so `cache_control` would do
  nothing — and nothing is returned to say so, both cache counters simply stay
  at zero. Worth recording so nobody adds it expecting a hit.
- **Cost shape:** **$0.10 per million input, $0.50 per million output** for
  prompts up to 100,000 tokens — which this is, by three orders of magnitude.
  (Opus 5.5 was $4/$20; Opus 5 was $5/$25.) A few hundred tokens each way is
  now a small fraction of a *hundredth* of a cent per report. Immaterial next
  to the 0.25 EUDemo being paid, and still not worth a budget mechanism.
- **Only figures go in the prompt**, and that is asserted in the failing
  direction: a test configures keys and accounts, produces a summary, and
  checks none of those values appears in what was sent. Unchanged by the model
  move.

_Alternative considered:_ keeping Opus 5.5 and accepting the cost. Rejected on
the user's instruction, and the task does not justify the tier — the figures are
already in the report, and the summary's job is to read them in plain language,
not to reason about them. Haiku 5.5 at `medium` effort is the cheaper setting
that keeps the one quality property that matters here: no reasoning in the
player's text.

### The merchant is a handler; the agent owns the port

Fell out of the readiness decision. A merchant that brought its own `Server`
could not exist before the facilitator did, so there would be nothing listening
to say "not ready" — the symptom of a forgotten process would be a connection
refused with no explanation attached, which is the problem readiness exists to
solve. So `createMerchantHandler` returns a request handler and the agent's own
listener routes to it, serving `/health` on the same port either way.
`createMerchantServer` remains as a thin wrapper for the tests.

### Moving the merchant split one test into two, deliberately

`round-trip.test.ts` stood up the merchant *and* the server's facilitator, and
was the facilitator's only coverage. Moving it wholesale was impossible — the
agent may not import the server — and moving it naively would have left the
party that holds the fee-paying key with no test at all, which task 2.2 names as
the worst available outcome.

So it became two files, along the ownership seam:

- `agent/src/round-trip.test.ts` keeps all eleven cases, against a facilitator
  built from the x402 library (`facilitator.fixture.ts`, excluded from the build
  like the tests, because a stand-in must never ship). This is arguably the
  stronger test: it proves the merchant speaks the protocol to *any* conforming
  facilitator rather than only to ours.
- `server/src/facilitator.test.ts` is new, and holds ours to the same endpoints
  over HTTP — including that a thrown settle comes back as a readable verdict
  carrying none of the library's message.

What no automated test now covers is the real pairing of our facilitator with
our merchant. That is deliberate and is covered by the live by-hand check, and
it is written down in both files because "a stand-in and the real thing can
disagree about what decides an answer" is a mistake this project has made once.

The three header names moved into `shared-types` as literal *types* for the
same reason: the payer declares them in the server, the merchant declares them
in the agent, and the compiler now rejects a pair that disagrees. A wrong header
name is indistinguishable from sending no payment, so there is nothing
downstream to catch it.

### The server keeps the payer and the facilitator

`paying.ts` stops starting a merchant per payment and points the payer at
`AGENT_URL` instead. This *simplifies* the server: the per-payment merchant
lifecycle goes away, because the agent's endpoint is long-lived.

One consequence to plan for: the payer currently buys from a merchant it just
started, so the resource URL is known. Now the agent must be running, and a
payment against a stopped agent must fail as a refusal with a clear reason
rather than a timeout nobody can read.

## Risks / Trade-offs

- **The report's figures are a product decision wearing a technical hat.** The
  list above is defensible and verifiable, but "what a market data report should
  contain" is not really a chain question. It is written as a spec requirement
  so it can be argued with, and the window width is called out as arbitrary.
- **A report produced while a player waits does ~N+3 chain round trips.** With a
  small window that is well under a second against testnet, but the window is
  the knob that could make a delivery feel slow. It is a setting, not a
  constant, for that reason.
- **The agent asking the registry about itself adds a dependency on the registry
  to the delivery path.** A registry outage then blocks delivery of an
  already-paid order. Mitigated by that being a clear, distinguishable reason
  and by the order staying payable-but-undelivered, which the free-retry rule
  already covers — but it is a real coupling, and the alternative (a setting)
  was rejected for worse reasons.
- **`ANTHROPIC_API_KEY` is a second secret in the project**, and the first that
  is not a chain key. The existing discipline covers it — a refusal names
  settings and never values — but it widens what "never print a secret" has to
  hold for. The agent is also the only process that holds it; the server and the
  browser never see it.
- **Moving `merchant.ts` moves its tests**, including the round-trip check that
  caught three real bugs. That check must keep passing against the agent, or the
  move has silently cost the project its best x402 test.
- **Two new capabilities in one change** is more spec surface than the last two
  changes each had. The split above is the mitigation; if `market-data-report`
  starts growing product requirements, it wants its own change rather than more
  of this one.

## Migration Plan

Nothing to migrate into: the report store starts empty and every record it reads
is one it wrote. The two settled orders in the payment ledger have no reports
and will not get retroactive ones — a report is produced when it is asked for.

Rolling back means restoring `merchant.ts` to the server, pointing `paying.ts`
back at a per-payment merchant, and removing the workspace. Produced reports are
then orphaned rather than wrong; nothing on chain is ours to undo.

### The price type is shared; the price itself is the agent's

Decided while building the workspace, because moving the merchant forced it.
`merchant.ts` needs `Price`, and the lint boundary forbids it importing the
server's `price.ts`. Duplicating the type would make the EUDemo price live in a
*third* place, and the type is the entire defence against a money string.

So `Price` — with `EudemoAsset` and `EudemoDecimals` — moved into
`@voxel-guard/shared-types`, which is what task 1.3 anticipated ("add what is
missing to the shared package rather than duplicating it"). The constructors and
the arithmetic (`eudemo`, `eudemoAtomic`, `covers`, `exceeds`) stay in the
server: that package ships no JavaScript, so it can hold the shape but not the
checks. The agent gets its own constructor, and it is the one that decides what
the report costs.

A side effect worth recording: `shared-types` had no `typecheck` script and was
only ever checked second-hand through whichever of `web` and `server` imported
it. A shared type nobody had imported yet could have been wrong silently. It had
a `tsconfig.json` already; what it lacked was a `typecheck` script to run it,
which it now has. (It also had to: npm 11.20's `--if-present` stopped tolerating
the missing script once a fourth workspace joined the run — the failure that
surfaced the gap.)

### The facilitator has to outlive a payment

Discovered while writing the agent's settings, and **not** anticipated by this
plan. The agent's merchant cannot start without a facilitator that answers:
`resourceServer.initialize()` asks one what it supports, which is exactly the
property that makes the three parties real. But the server currently starts the
facilitator *per payment*, on an **ephemeral** port, and tears it down after —
so there is no URL the agent could be configured with.

Moving the merchant therefore forces the facilitator to become long-lived on a
known port too. This is a change to the server's lifecycle that `proposal.md`
describes only as "`paying.ts` stops starting a merchant" — it stops starting a
facilitator per payment as well.

**Decided:** the facilitator stays inside the server process, long-lived on its
own fixed loopback port, as its own module with its own HTTP listener. It is
still a separate party, because being a separate party is about the protocol and
not about the process table: the merchant reaches it over HTTP, at a URL, and
could not tell the difference if it moved. The agent reads
`AGENT_FACILITATOR_URL`; the server gets a matching fixed port setting.

Keeping it in the server process is also what keeps the fee-paying key where it
already is. Splitting the facilitator out would mean a third process holding a
Concordium signing key, which is a wider change to how secrets are handled than
this change should be making.

_Alternative considered:_ the facilitator as its own process. Rejected for now
and recorded under Path to production — it is the more faithful arrangement, and
the reason to do it is deployment rather than correctness.

### Nothing may depend on a startup order

The obvious consequence of the above would be an order — facilitator, then
agent, then server — and an order is a thing that gets forgotten, documented,
and then forgotten again. Worse, it would make the agent's startup depend on a
process it is supposed to be independent of.

So the agent **does not require one**. If the facilitator is not reachable when
it starts, it starts anyway: it keeps trying within a deadline, answers its
health check with not-ready until it succeeds, and refuses to sell while
not-ready with a reason that says so. It never crashes, and it needs no restart
once the facilitator appears.

This is the same discipline the rest of the project already applies to outages —
an unreachable dependency is a value to report, never an exception to die on —
applied to startup instead of to a request. It also means the three processes can
be started in any order, which is one fewer thing for a README to be wrong
about.

Note what this does *not* soften: a merchant with no facilitator still sells
nothing. Readiness is reported, not worked around, and "not ready" is
deliberately distinguishable from "your payment failed" — they are different
problems with different people to fix them.

## Path to production

Not this change, and not guesses about scale — just the things this change
deliberately stopped short of, recorded so the reasoning is not re-derived.

- **The facilitator as its own process.** Decided against above, on the grounds
  that it would put a Concordium signing key in a third process. The case for
  doing it eventually is deployment, not correctness: the facilitator is the
  only component holding the fee-paying key, and a party that sponsors fees for
  a payer it does not trust is exactly the thing you would want to run and scale
  on its own. Because the merchant already reaches it over HTTP at a configured
  URL, the move is a deployment change and not a code change — `paying.ts`
  stopping its listener and the URL pointing elsewhere. **Keeping that true is
  the point of the fixed-port module split**: nothing may reach the facilitator
  except over HTTP, or the seam closes quietly.
- **Loopback is doing security's job.** Every URL in this change is checked to be
  loopback, which is right for three processes on a laptop and is not a security
  model. Off one machine these are unauthenticated HTTP endpoints: the agent
  would need to authenticate the facilitator and vice versa, and the merchant
  endpoint would need to not be openly callable. The loopback check is what
  makes that a deliberate future decision rather than an accident waiting for a
  bind address.

## Open Questions

- **How wide the recent-blocks window should be.** Starts small and configurable;
  the right number is whatever keeps a delivery feeling instant.
- **Whether the agent should cache its own wallet for the process's life or ask
  per payment.** Per payment is simpler and correct; caching is an optimisation
  to make only if the round trip shows up.
- **What a second service would share with this one.** If change 2 or the 1309
  work spawns another agent, the chain-reading and store code are the obvious
  common parts — but one agent is not yet evidence of a pattern.
