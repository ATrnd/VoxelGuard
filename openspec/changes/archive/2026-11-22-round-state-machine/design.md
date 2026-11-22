# Design

## Context

See proposal.md — Why, and its section on the event-vocabulary gap. The
relevant existing state:

- `round.ts` gives `ROUND_STEPS`, `RoundStep`, `RoundPhase` and
  `roundStepPosition`, which this change uses to compare an event's step with
  the round's current one rather than hard-coding the order again.
- `event.ts` gives the eleven event kinds, `GAME_EVENT_TYPES`, a compile-time
  exhaustiveness assertion tying the two together, and a `JsonValue`
  recordability assertion.
- `agent.ts` gives `AgentId`; `verification.ts`, `payment.ts` and `delivery.ts`
  give the ports, which this change deliberately does not touch or call.
- `game` may import only `shared` and its own modules, enforced by lint.

## Goals / Non-Goals

**Goals:**

- Make every core rule a single unit test against a pure function, with a
  reason code the test can assert exactly.
- Keep the step order written in exactly one place — `ROUND_STEPS` — so this
  change cannot disagree with `round-steps`.

**Non-Goals:**

- Calling any port, reading any clock, or producing events. This function only
  judges events handed to it.
- Rules for sending an agent away or ending a round. Both are the follow-up
  change, and the design below makes their absence explicit rather than silent.

## Decisions

### A fixed reason-code union, and a fixed order of checks

The reasons are a string literal union:

```
wrong-round | out-of-order | agent-not-present | agent-already-present
agent-not-arrived | verification-not-started | not-verified | already-paid
not-paid | not-delivered | rule-not-defined
```

Checks run in a fixed order — **round number, then step order, then the event's
own preconditions**. Without a defined order, an event that breaks two rules at
once would have an unpredictable reason code and its test would be asserting an
implementation accident. With it, "a payment while still choosing a service" is
always `out-of-order`, and `not-verified` is always about the agent rather than
the timing.

Alternative considered: a richer rejection carrying every broken rule. Rejected
— the UI needs one message, the log one reason, and a list invites callers to
pick whichever element suits them.

### The event-to-step map, and why only a later step is refused

Each event kind maps to the step it belongs to: round-requested → request,
service-chosen → choose-service, agent-arrived and agent-picked → pick-agent,
the three verification events → verify, payment-made → pay, delivery-received
and delivery-collected → receive.

An event is refused as out of order only when its step's position is **strictly
greater** than the current phase's. Earlier-step events are allowed through,
which is load-bearing rather than lax: agents keep arriving after the round has
moved on, and a verification is retried after an outage. Rejecting them would
break both rules this change is here to enforce.

### Accepting an earlier-step event never moves the phase backwards

Because earlier-step events are allowed, the phase has to be protected from
them. The phase changes only when an accepted event **completes the current
step**; otherwise it stays exactly as it was. So another agent arriving during
the verify step leaves the phase at verify, and a stray round-requested during
the pay step cannot drag the round back to choose-service.

The one backwards move in the whole machine is the specified exception: a failed
verification returns the phase to pick-agent. It is written as its own rule, not
as a general capability, so nothing else can reach backwards.

Phase advances on: round-requested → choose-service; service-chosen →
pick-agent; agent-picked → verify; verification-finished passed → pay;
payment-made → receive. A collected delivery leaves the phase at receive,
because moving past it is the round-end question and out of scope.

### Agent status is the only record of progress; nothing is duplicated

Round state carries the round number, the phase, the chosen service, and an
ordered list of the agents present with each one's status:

```
arrived | picked | verifying | verified-passed | verified-failed
check-unavailable | paid | delivered | collected
```

Every remaining rule reads off those statuses rather than a separate field:
"already paid" is any agent at paid or beyond; "nothing delivered yet" is no
agent at delivered or beyond. Adding `paidAgentId` or a `hasDelivered` flag
would create two sources of truth that could disagree, and the state is logged,
so a contradiction would be preserved forever.

The agents are an **ordered list**, not a lookup keyed by id, so arrival order
survives for whatever later displays them. Lookup is a scan; with a handful of
agents that is irrelevant, and the number of agents is deliberately not
hard-coded anywhere.

### Verification may restart from picked or unavailable, never from a verdict

`verification-started` is accepted when the agent's status is arrived, picked or
check-unavailable. It is refused for an agent at verified-passed or
verified-failed: a caught villain is not re-verifiable, and the player picks
someone else instead. `agent-picked` is accepted only from arrived, which is
what makes "pick another agent that has arrived" precise.

### Out-of-scope events are refused with `rule-not-defined`

The function must answer for all twelve event kinds. For agent-sent-away and
round-finished it returns a refusal naming `rule-not-defined`.

Alternative considered: accept them with the state unchanged. Rejected
outright — it would let a round be recorded as finished with no payment and no
delivery, which is the opposite of the rule the game exists to keep. An explicit
refusal is honest, is testable, and is the single line the follow-up change
replaces.

### The twelfth event kind, and letting the compiler find the work

`verification-unavailable` is added as its own kind carrying the round, the
agent and a plain-text reason — never a role, and never an outcome field that
could be mistaken for a verdict.

Two existing compile-time guarantees turn this into a guided edit rather than a
hunt: the exhaustiveness assertion fails until `GAME_EVENT_TYPES` lists the new
kind, and the event test's mapped sample type fails until a sample of the new
kind exists. The archived event tests also assert a count of eleven, which will
fail loudly. All three are expected and are listed as tasks.

### State and result are both asserted recordable

`RoundState` and the result type both carry the `JsonValue` assertion, declared
as `type` aliases for the reason established two changes ago — an `interface`
silently fails that constraint. Both end up in the log: the state alongside the
accepted event, the reason code alongside the refusal.

## Risks / Trade-offs

- **`not-verified` is only reachable once the round is at the pay step, which
  itself requires a passed verification** → So the test for it must set up a
  round where one agent passed and then attempt payment for a *different*
  agent. That is the real-world shape of the bug the rule prevents, and it is
  written that way in the spec. A payment attempted earlier is `out-of-order`,
  which is tested separately so neither code hides the other.
- **`rule-not-defined` is a rule about having no rule** → It will be deleted by
  the follow-up change. Naming it explicitly, with its own requirement and
  tests, means the follow-up has a failing test to replace rather than an
  accidental acceptance to discover.
- **Editing `event.ts` and `event.test.ts`, whose capability is archived** →
  Unavoidable: the vocabulary genuinely lacked the event, as the proposal
  explains. The three compile-time failures above bound the work, and the
  twelfth kind is additive, so no existing event changes shape.
- **Agent statuses encode both the verification journey and the payment
  journey** → A single status cannot say "passed verification and was paid"
  separately from "paid". Accepted: the rules only need the furthest point
  reached, and paid implies passed because that is the only route to paid.

## Open Questions

- Whether refusals should themselves be recorded in the hash-chained log, and
  under what event. Safely deferrable: the reason codes are already recordable
  data, and the answer belongs to the log change, which owns the envelope. It
  changes no requirement and no task here.
