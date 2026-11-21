# Design

## Context

See proposal.md — Why. The relevant existing state:

- `web/src/game/agent.ts` holds `Agent`, `AgentRole`, the two-variant
  `AgentRoleKnowledge`, and `isLegit`, which currently returns a plain
  `boolean`. Its `Branded<T, Tag>` helper is module-private.
- `web/src/shared/index.ts` holds `JsonValue`, used by game events to make
  recordability a compile-time property.
- `game` may import only `shared`, and `services` may import `game` but not the
  reverse — both enforced by lint. Putting the ports in `game` is therefore not
  just convention: the dependency direction is already mechanically guaranteed.
- `agent-identity` already requires that only a verification result can
  establish a role, and ships no producer. This change adds the producer.

## Goals / Non-Goals

**Goals:**

- Make the two rules that matter most unrepresentable rather than merely
  documented: no payment without a passed verification, and no role revealed by
  an outage.
- Keep every expected failure a value, so no caller needs a `try`/`catch` to
  stay correct.

**Non-Goals:**

- Implementing, faking or mocking any port. A fake would be the easiest thing
  here to write and the hardest to delete; the state machine change is the
  first thing with a real reason to need one.
- Deciding anything about what a delivery contains, which checks verification
  runs, or where it runs.

## Decisions

Each type-level claim below was checked against the project's own `tsc` before
being written down. The four intended rejections all fired, and nothing else
did.

### The verification result makes contradictions unrepresentable

```
| { outcome: 'passed';      role: 'legit' }
| { outcome: 'failed';      role: 'villain' | 'stranger' }
| { outcome: 'unavailable'; reason: string }
```

Verified: `{ outcome: 'passed', role: 'villain' }` is rejected
(`Type '"villain"' is not assignable to type '"legit"'`). `failed` is one
variant carrying two roles rather than two variants — equivalent, and shorter.

`unavailable` carries a human-readable `reason` so the retry prompt and the log
have something to say, and carries no `role` field at all, so there is nothing
to read even by mistake.

### `unavailable` is excluded from the reveal operation by type

The reveal helper takes `Exclude<VerificationResult, { outcome: 'unavailable' }>`.
Verified: passing an unavailable result is rejected, while a passed result is
accepted. This is what makes "an outage is never a verdict" structural rather
than a rule someone has to remember.

Alternative considered: accept the full union and return the agent unchanged for
`unavailable`. Rejected — a silent no-op is exactly how a caller ends up
believing a role was established when it was not.

### `LegitAgent`, and narrowing the existing `isLegit` into a type guard

`LegitAgent` is `Agent` intersected with a `roleKnowledge` fixed to established
legit, and lives in `agent.ts` — it is a refinement of an agent, so putting it
anywhere else would mean `agent.ts` importing from a module that imports it.

`isLegit` changes from `(agent: Agent) => boolean` to
`(agent: Agent) => agent is LegitAgent`. Its body and runtime behavior are
unchanged, so `agent-identity`'s requirement that the game can report whether an
agent is legit still holds exactly as written — the answer is simply also usable
to narrow. Verified: the predicate is declarable, a plain `Agent` is rejected by
the payment port, and the same value is accepted inside `if (isLegit(agent))`.

This is the mechanism behind the payment capability's "cannot be expressed"
requirement. Without it, "only pay a legit agent" would be a comment.

### A service id, an order reference **and** an amount are all branded

The probe found a hole in the first plan. With `amount` as a plain `string`, a
branded `OrderRef` is assignable to it, so `pay(order, agent, orderRef)` would
have compiled — passing the order reference as the amount. The payment spec
requires that supplying them "the wrong way round" be rejected *in either
direction*, so the amount has to be branded too. Verified: two differently
branded strings reject each other.

`ServiceId`, `OrderRef` and `Amount` are therefore all branded text. The
receipt's transaction reference and the delivery's reference stay plain text:
those are payloads being read out of a result, not arguments that could be
silently matched to the wrong parameter.

A branded value is assignable to a plain `string` — also verified — so these
flow into the existing `service-chosen` and `payment-made` event fields with no
conversion, and this change touches no archived event code.

### `Branded` moves to `shared`, beside `JsonValue`

The new id types need it, and it is a generic, dependency-free type utility,
which is precisely what `shared` is for. `agent.ts` imports it instead of
declaring it. Tags keep the types distinct, so `AgentId` and `AgentTokenId` are
unaffected.

Alternative considered: export `Branded` from `agent.ts`. Rejected — it would
make an agent module the home of a general-purpose utility and have the payment
and delivery modules importing from `agent.ts` for a reason unrelated to agents.

### Result types are `type` aliases; ports are interfaces

Every result and payload type is a `type` alias so the `JsonValue` assertion can
see it — the rule established by the previous change, where an `interface` fails
the constraint because TypeScript withholds its implicit index signature.
Verified again here, including with a branded field inside the result.

The ports themselves are interfaces and deliberately carry **no** `JsonValue`
assertion: they hold functions, so they are not recordable and were never meant
to be. Only what crosses back into the game core is constrained.

### All three ports are async

The request requires it only of verification, but payment and delivery will both
be server calls. A synchronous signature would have to be widened later, which
is a change to every caller rather than to one module.

## Risks / Trade-offs

- **"A missing on-chain token means stranger" cannot be enforced by a type.**
  The result type does not see the agent, so nothing stops an implementation
  returning `passed` for an agent that claims no token. Stated as a requirement
  instead, and this change ships no implementation to get it wrong. Naming the
  limit here is better than implying the type covers it. The change that first
  implements the verification port must carry a tracked task for a test that an
  agent claiming no on-chain token yields failed-with-stranger — recorded under
  "Obligation carried to the first real verification implementation" in
  tasks.md, so it is picked up rather than rediscovered.
- **Three edits land in `agent.ts` and `shared/index.ts`, whose capabilities are
  already archived** → All three are behavior-preserving: importing `Branded`
  rather than declaring it, adding a type, and narrowing a return type whose
  runtime value is unchanged. No archived requirement changes meaning.
- **Branding the amount adds friction at call sites** → A caller must wrap a
  string once. Accepted: the alternative is a silent, plausible mix-up between
  two text arguments standing next to each other.
- **The reveal helper returns a plain `Agent`, not a `LegitAgent` when the
  result passed** → Callers heading for payment pass through `isLegit` first. A
  conditional return type would save that step at the cost of a signature few
  readers can parse; the guard is one line and reads as what it is.

## Open Questions

- Whether `unavailable` should also carry a machine-readable code beside its
  human-readable reason, for retry policy or metrics. Safely deferrable: it adds
  a field to one variant, changes no requirement and no task here, and the case
  for it only becomes real once something automated reacts to outages.
