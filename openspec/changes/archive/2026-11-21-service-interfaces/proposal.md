# Proposal

## Why

The game core can describe agents, steps and events, but it cannot yet say how
anything gets done: how an agent is verified, how a payment is made, how a
delivery arrives. Those three things all cross the boundary out of the browser,
and the core must not know or care where they happen.

Two rules make defining them now urgent rather than convenient:

- **No payment without a passed verification.** If the payment call accepts any
  agent, that rule lives in whoever remembers to check. Expressed as a type, an
  unverified, villain or stranger agent cannot be passed at all.
- **A legit agent must never be shown as failed because of an outage.** A
  two-way pass/fail result forces an implementation to report a network
  failure as a verification failure, which would brand a legitimate agent a
  villain. The result needs a third outcome from the start.

This change also delivers the single producer of an established role that
`agent-identity` was written to anticipate.

## What Changes

- **Verification port**: takes an agent and asynchronously returns a
  verification result. Implementation-agnostic — the real one will ask the
  server.
- **Verification result** as a union that makes an invalid combination
  uncompilable: `passed` carries only `legit`; `failed` carries only `villain`
  or `stranger`; and a third outcome, `unavailable`, carries no role at all.
- **Reveal helper**: takes an agent and a verification result that revealed a
  role, and returns a new agent with its role established. It does not accept
  `unavailable`. This is the single producer `agent-identity` promised.
- **Payment port**: takes an order reference, an agent **typed** as established
  legit, and an amount as text; returns a receipt or a failure.
- **Delivery port**: takes an order reference; returns a delivery (an opaque
  reference plus what the player needs to view and download it) or a failure.
- **Expected failures are values, never thrown.** Every port returns a result
  type describing both outcomes.
- All result values are read-only plain serializable data, under the same
  `JsonValue` rule as game events, because they will be logged.
- Identifier types for a service and an order reference, so neither can be
  confused with the other or with an amount — all three are text.

Out of scope and deliberately absent: implementations, mocks or fakes of any
port, the state machine, UI, and Concordium code. The ports say what is needed,
not how or where it happens.

## Capabilities

### New Capabilities

- `agent-verification`: how an agent's true role becomes known — the request to
  verify, what a verification result may and may not say, and the rule that an
  outage is never a verdict about the agent.
- `payment`: paying for an ordered service — who may be paid, what a payment
  reports back, and how failure is surfaced.
- `delivery`: receiving the ordered service — how a delivery is referred to and
  made available to the player, and how failure is surfaced.

### Modified Capabilities

- `agent-identity`: gains a requirement for the one operation that establishes
  an agent's role. Its existing requirement that only a verification result can
  establish a role is unchanged and still holds — this adds the operation that
  rule anticipated, it does not relax it.

## Impact

- **Code**: new modules under `web/src/game/` plus their tests; small
  behavior-preserving edits to `web/src/game/agent.ts` and
  `web/src/shared/index.ts` (see design.md). `game` imports only `shared` and
  its own modules, matching the boundaries lint already enforces.
- **Dependency direction**: the ports live in `game`, so later service
  implementations depend on the game core and never the reverse. The lint rule
  that `services` may import `game` but not vice versa already enforces this.
- **Dependencies**: none added.
- **Later changes**: the service implementations satisfy these ports; the state
  machine calls them and decides what may follow what; the hash-chained log
  records the result values.

### A structural note worth your attention

The reveal operation is specified as an **addition to `agent-identity`**, not as
part of `agent-verification`. That capability's Purpose already covers "what the
game currently knows about its true role", and the archived `agent-roles`
proposal stated in writing that future requirements about revealing a role
belong there. Splitting it out now would contradict that commitment and leave
two capabilities both owning role knowledge. The verification *result* and the
*port* are new territory and do get their own capability.

### Recorded assumptions

None touches the open decisions: delivery contents and format, how a villain's
credentials are broken, which checks verification runs, and where it runs all
stay undecided.

- **All three ports are async.** The request only requires it of verification,
  but a payment or delivery port that cannot return a promise is unimplementable
  against a server, so making them synchronous would force a redesign later.
- **`failed` is one variant carrying `villain | stranger`**, rather than two
  separate variants. Equivalent, and an invalid pairing such as passed-with-
  villain is still uncompilable.
- **`unavailable` carries a plain human-readable reason**, so the retry prompt
  and the log have something to say. It carries no role, by rule.
- **A service id and an order reference are branded text**; the receipt's
  transaction reference and the delivery reference stay plain text inside result
  values. The first two are passed as arguments where a mix-up is silent and
  likely; the latter two are payloads being read, not arguments being matched.
- **Existing event fields are left as plain text.** A branded value is
  assignable to a plain `string`, so a service id or order reference flows into
  the existing `service-chosen` and `payment-made` events with no conversion
  and no edit to the archived change's code.
- **The reveal helper returns a plain agent**, not a narrowed legit agent.
  Callers that need the legit-only type use the reporting helper that already
  exists for that question, which this change narrows into a type guard.
