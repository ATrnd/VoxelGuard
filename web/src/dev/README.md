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

Vite takes the next free port if 5173 is busy, so use whichever address it
prints — the `?dev-round` part is the bit that matters.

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
stand-in. Payment and delivery stay stood in, so a whole round still completes.

Changing the switch starts a fresh session, as every cast change does. If the
server is not running, verification reads `check-unavailable` and the agent is
not branded — an outage is never a verdict. A `BAD REQUEST` line in the activity
list means the browser sent something the endpoint refused; the console says
what.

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
