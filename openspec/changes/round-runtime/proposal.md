# Proposal

## Why

Eight capabilities describe the game and nothing plays it. Every rule is a pure
function nobody calls: no player action turns into an event, no port is ever
invoked, and the two decision functions have never met. The game core is
complete and inert.

A runtime closes that gap, and it is production code rather than a harness — the
real Concordium services plug into the same three ports later with no change to
it. Two things only a runtime can establish:

- **Deliveries must not block anything.** The order book made an order outlive
  its round; nothing yet starts a delivery, keeps it off the round's critical
  path, or lets a new round begin while one is still running.
- **A double-click must not pay twice.** The one-payment rule rejects a second
  *accepted* payment, but nothing stops two payment *calls* racing before either
  resolves. That guard can only live where the calls are made.

It also discharges the routing obligation the orders change recorded: nothing has
yet proven that every event kind reaches each machine that claims it.

## What Changes

- **A runtime** holding the round state, the order book and the agents present,
  exposing the player's actions: request a round, choose a service, pick,
  verify, pay, send away, end round, collect, retry. Agent arrivals are fed in;
  who arrives is not decided here.
- **Every state change goes through a decision function.** The runtime decides
  no game rule. A rejection is reported and changes nothing.
- **The three ports are called asynchronously**, their results fed back as
  events. A port failure is a value, never a crash.
- **Routing**: payment events reach both the round and the order book; delivery
  events reach only the book. **Each machine decides independently** — one
  refusing does not stop the other, which is what lets a payment that lands
  after the round ended still create its order.
- **A successful payment starts its delivery automatically**, in the background.
- **In-progress guards, refused before any port is called**: one verify per
  agent, one payment per round, one delivery per order.
- **Listeners** for accepted events, rejections and state changes. A listener
  that throws breaks nothing and does not stop the others being notified.
- **Everything impure is injected**: the three ports and a source of new order
  references. The runtime reads no clock and uses no randomness.
- **Fake ports** for tests and development: deterministic, configurable per
  agent as legit, villain, stranger or outage, plus payment and delivery
  failures, with an optional injected delay.

Out of scope: how many agents arrive and in what order, what a delivery
contains, and whether the UI confirms before dismissing a paid agent. **Saving
orders across a page reload is out of scope and noted for later** — nothing here
persists anything.

## Capabilities

### New Capabilities

- `round-runtime`: how a round is actually driven — the player's actions, the
  order events are routed to, the guards that stop a port being called twice,
  and what listeners are told.
- `fake-services`: deterministic stand-ins for the three ports, what each
  configured agent does, and the guarantee that they never reach production.

### Modified Capabilities

None. The routing obligation and the no-token-means-stranger obligation were
recorded in earlier changes' tasks rather than as requirements; this change
satisfies both without altering any existing requirement.

## Where it lives, and how the UI reaches it

The lint layers decide this, and the answer has three parts:

- **The runtime's interface lives in `game`.** It is a type: the player's
  actions and the subscription. `scene` and `ui` may import `game`, so the UI
  can depend on it.
- **The implementation lives in `services`.** It is impure — stateful and
  asynchronous — and `services` is the only layer that may import `game` while
  being invisible to `scene` and `ui`.
- **`main.ts` wires them.** The entry file may import everything, so it
  constructs the implementation and hands it to the UI as the game-layer
  interface. The UI never names `services`, and the rule that `scene` and `ui`
  never import it holds without exception.

That split is the whole reason the interface is a separate type rather than the
class being exported directly.

### The fakes go in `dev`, and that moves some tests

The request asks for the fakes to be placed so that exclusion from production is
*enforced*, like the dev layer. So they go in `web/src/dev/` — where nothing but
`main.ts` may import them, and where the production build has already been
proven to exclude the layer entirely.

**The consequence is worth stating plainly: the lint boundaries govern test
files too** (`boundaries/include` is `web/src/**/*.ts`), and no layer's allow
list contains `dev`. So a test in `services/` cannot import the fakes — and
every test that drives the runtime with fakes has to live in `web/src/dev/`
alongside them. `dev` may import `services`, so those tests can reach the
runtime; the cost is that the runtime's end-to-end tests sit in `dev` rather
than beside the runtime.

The alternative — fakes in `services`, tests beside the runtime — was rejected
because nothing would then stop production code importing a fake. Tree-shaking
is not enforcement.

## Impact

- **Code**: a new runtime interface in `game`, its implementation in
  `services`, the fakes and the end-to-end tests in `dev`. Two small runtime
  lists added to `event.ts` so routing can be proven exhaustive (see design).
- **Dependencies**: none added.
- **Later changes**: the real services implement the same ports; the
  hash-chained log subscribes as a listener; the UI specs consume the interface.

### Two things the request assumes that the code does not yet provide

- **Only verification has a "started" event.** The vocabulary has
  `verification-started` — which the round rules require before an outcome — but
  no payment-started or delivery-started. Nothing in the rules needs them, so
  this change adds no event kinds: in-flight calls are tracked as **runtime**
  state and reported in state changes, which is what a spinner needs. Adding
  the two events would mean two more kinds and two more `game-events`
  requirements; say the word and it becomes a separate change.
- **The runtime must hold the agents itself.** `RoundState` records only an
  agent's id and status, while `verify` needs an `Agent` and `pay` needs a
  `LegitAgent`. So the runtime keeps the arrivals it was given, replaces an
  agent with the result of the reveal helper when a verification reveals a role,
  and narrows with the legit check before paying — which is exactly the single
  producer the service interfaces change built.

### Recorded assumptions

None touches the open decisions.

- **Runtime refusals and game rejections are different things**, both reported
  to listeners. A guard that refuses before calling a port is not a game rule:
  the rules remain the only authority on state. A guard never permits anything
  the rules forbid — the one-payment rule is enforced twice over, once by the
  guard against a racing call and once by the decision function against a second
  accepted payment.
- **Ending a round is all-or-nothing.** It is a sequence of ordinary events —
  dismiss everyone, then finish — computed against a working copy and committed
  only if every one is accepted, so a refusal partway leaves the round untouched.
- **A late verification result is reported as a rejection, not swallowed.** The
  round rules already refuse it for a dismissed agent; the runtime reports that
  refusal rather than hiding it, so the log sees what happened.
- **The runtime exposes its own in-flight view** — which agents are being
  verified, whether a payment is running, which orders are being delivered —
  separate from game state and never logged as events.
