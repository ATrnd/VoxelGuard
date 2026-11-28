Development-only tooling; loaded by main.ts only when `import.meta.env.DEV`, and
proven absent from the production build. Nothing but the entry file may import
this layer, which is what keeps a stand-in service out of what players receive.

## The round harness

A page for playing a whole round by hand against the stand-in services.

```
npm run dev:web
# then open the address it prints, with the marker appended:
http://localhost:5173/?dev-round
```

The dev server is **pinned to 5173** with `strictPort`, so a busy port fails at
startup rather than quietly moving — the server allows exactly one browser
origin, and a silent move would break verification with CORS as the only clue.
Free the port rather than looking for another address.

Without `?dev-round` the page is the ordinary development page; the harness only
appears when it is asked for.

What it offers: a cast (which agents arrive, what each turns out to be when
verified, whether payments or deliveries fail, whether answers are held back), a
control for every action the runtime exposes, plain-text readouts of the step,
the agents, the orders and what is in flight, and a running list of everything
accepted, rejected or refused with its reason.

Two ways to start over, which are not the same thing: **request a round** again
begins the next round and keeps the orders, because an order outlives its round;
**reset** throws the runtime away and starts clean.

With **hold answers** on, a verification, payment or delivery waits until
**release** is pressed, and each release frees only what is waiting at that
moment — so the steps can be watched one at a time.

### Verifying against the real server

With `npm run dev:server` running, tick **verify against the real server** and
verification is answered by the Concordium agent registry instead of the
stand-in. Delivery stays stood in, so a whole round still completes; payment
follows the switch below.

Changing the switch starts a fresh session, as every cast change does.

**Against the real server the claimed token decides the verdict**, not the
cast's role — the answer comes from the chain. Each cast member claims its own:
`agent-legit` claims token 1309's address and passes as legit; `agent-villain`
claims 1484's, whose card no longer hashes to the chain, and fails as a villain;
`agent-stranger` claims nothing and fails as a stranger.

`agent-outage` is the awkward one. An outage is a property of the service, not
of an agent, so no token can truly stage one — and it cannot claim _nothing_,
because the stand-ins treat an absent token as deciding the matter, which would
cost the harness its outage role. So it claims a deliberately invalid address:
the registry cannot make sense of it and no verdict comes back, which reads as
`check-unavailable` on both paths. **To see a genuine outage, stop the server.**

If the server is not running, verification reads `check-unavailable` and the
agent is not branded — an outage is never a verdict. A `BAD REQUEST` line in the
activity list means the browser sent something the endpoint refused; the console
says what.

### A payment that comes back pending

Tick **payments come back pending** and the stand-in answers every payment as
submitted-but-not-confirmed. Nothing is announced as a failure, no order is
created yet, and the payment appears under **unresolved payments** with its
reference — press **resolve** to ask again.

With the stand-in, resolving reports the payment as settled: the order appears,
the delivery that follows a payment begins, and the round reaches a collected
delivery. That is the path a real pending payment would take.

**Stand-in only.** A real pending payment needs a confirmation that times out,
which a testnet will not do on request, so with **pay for real** on this switch
does nothing. It exists because the alternative is never exercising the path.

Why it matters: a pending payment used to be reported as a failure, and a
failure carries no order — so a player could pay and have nothing to show for
it. An unresolved payment is money that may have moved, so it is kept until the
chain settles the question.

### Paying for real

**This spends real testnet EUDemo.** Tick **pay for real** and the payment is
made by the server over x402 instead of by the stand-in: 0.25 EUDemo moves from
the player's account to the agent's own on-chain payment wallet, and the server
confirms it by reading the chain.

It needs the server's four paying settings in `.env` — see `.env.example` for
the names. Without them the server refuses to start and says which are missing.

**Pay for real requires verify for real**, and the two switches move together:
ticking payment on turns verification on, and turning verification off turns
payment off. The reason is that the server establishes the agent's verdict
_again_ before it pays, so paying for real while verifying against a stand-in
would mean the round and the money disagreed about who the agent is. The
session refuses that combination outright rather than quietly picking one.

Only the legit agent can be paid: the server verifies the claimed token itself,
so the villain and the stranger are refused with a reason, whatever the cast
says. The price, the per-payment cap and the payment ledger are the server's and
this switch does not touch them.

An order can only be paid once. The ledger survives a restart, so paying the
same order again is refused — start a new round for a new order.

### What it is not

It is a developer harness, not the game. It is deliberately not the roadmap bar,
the Agent Card, the service window or the order tracker, it has no stylesheet,
and nothing about how it looks should be read as a decision about the real
interface. Those screens get specified one change at a time; if this page starts
to look like a design, that is the signal to stop and specify the real one
instead.

It also builds the runtime the same way the real interface will — the session
module is the only place that knows about stand-ins, and a lint rule stops the
page itself reaching past the `RoundRuntime` interface.
