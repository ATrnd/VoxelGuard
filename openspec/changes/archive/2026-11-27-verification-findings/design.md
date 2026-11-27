# Design

## Context

See proposal.md — Why. Three facts from the code shape this, all observed:

- **`verifyAgent` already holds the whole result.** It assigns
  `result = await parts.verification.verify(agent)`, branches on
  `result.outcome`, dispatches an event carrying `outcome` alone, and lets the
  result go out of scope. Nothing has to be re-fetched or re-derived; it only
  has to be kept.
- **`inFlight` is the precedent, exactly.** Runtime state, derived from what a
  service is doing, exposed through the interface, announced with
  `state-changed`, read by no rule, never an event. The findings are the same
  kind of thing and should look the same.
- **`waiting(change)` already exists** — the helper the runtime got when it was
  announcing a wait too late. Writing a finding through it gets the notice for
  free and keeps "mutate, then tell" in one place.

## Goals / Non-Goals

**Goals:**

- Let a screen answer "why did that fail?" from the interface it already has.
- Keep the event vocabulary and the deciders untouched.
- Make it obvious that findings decide nothing.

**Non-Goals:**

- No history of attempts. Latest only — a deferred question stays deferred.
- No change to `verification-finished`, and no new event kind.
- No persistence, no log, no player-facing screen.
- No new reader on `RoundState`. The round is what the rules decided; this is
  not.

## Decisions

### A record on the runtime, beside the in-flight sets

```
type VerificationFindings = { readonly [agentId: string]: VerificationResult };

// on the interface, beside round(), orders() and inFlight():
readonly findings: () => VerificationFindings;
```

A record rather than a list, for the same reason the order book is one: lookup
by id is the only access a screen needs, and a missing key is exactly "nobody
has verified that agent".

The type goes in `game`, beside `InFlight`, because it is part of the runtime's
interface. `VerificationResult` itself already lives in
`@voxel-guard/shared-types`, which `game` may import.

### Written through `waiting`, so the notice is not forgotten

```
waiting(() => {
  findings = { ...findings, [agentId]: result };
});
```

The helper exists because this runtime once announced a change *before* making
it, and a watcher read the previous answer. Reusing it means a screen told
"something changed" can read the finding that caused the telling. A plain
assignment would reintroduce the bug the helper was added to fix.

Both branches write: a verdict writes its result, an outage writes its reason.
The outage case matters most — it is the one a player will retry, and "could not
be checked, because…" is more use than silence.

### Only written when the rules accepted the result

`dispatch` already answers whether the rules took an event: a round-only event
that `applyEvent` refused comes back as `rejected`, and one it accepted comes
back as `accepted`. So the finding is written **after** that answer, and only on
acceptance:

```
const landed = dispatch({ type: 'verification-finished', … });
if (landed.outcome === 'accepted') {
  waiting(() => { findings = { ...findings, [agentId]: result }; });
}
```

The case this prevents is real and already tested elsewhere: an agent sent away
while its verification is in flight. The round refuses the late result — the
agent is gone — and reports the refusal. Without this check the findings would
say that agent failed `hash_matches_on_chain` while the round says it was never
verified, which is exactly the kind of disagreement the project avoids by having
one source of truth.

The rule generalises: **every finding belongs to a verification the round
accepted.** A screen can therefore show a finding beside a status without
checking whether they agree.

### Cleared where the roster is cleared

`requestRound` already resets the round, the roster and the chosen service for a
new round. The findings are reset in the same place: they describe this round's
agents, and the agents are going.

An agent sent away keeps its finding until then, because the round still lists
it — a screen showing a dismissed agent's row should still be able to say why it
was dismissed.

### The event stays as it is, and that is the point

`verification-finished` keeps `outcome: 'passed' | 'failed'` and nothing more.

Two reasons, and the second is the real one. The events are the hash-chained
log's content, so **what the log records is the log change's decision** — it may
want the checks, may want them summarised, or may deliberately refuse a third
party's wording in a tamper-evident record. Putting them in the event now would
settle that by accident, inside a change about a readout.

(The first reason is weaker and worth naming as such: the fifteen event kinds
and their shapes are proven exhaustive in several places, so adding a field is
not free. But it would work, and `game-events`' recordability constraint would
be satisfied — which is why the decision has to rest on the log, not on cost.)

### How the page shows it

One line per agent in the existing readout, with the finding appended:

```
agents:
  agent-legit — verified-passed
  agent-villain — verified-failed — failed: hash_matches_on_chain
  agent-outage — check-unavailable — could not be checked: the agent's card …
  agent-stranger — arrived
```

Rules for the text: a failed verdict names the failing checks; a passed one says
so without listing fourteen passing checks, which would bury the readout; an
outage gives its reason; an unverified agent gets nothing appended. The page
stays plain text, as `dev-round-page` requires.

The page reads this from `RoundRuntime` like everything else, so its lint rule
is untouched.

## Risks / Trade-offs

- **A reader that decides something** would quietly make findings part of the
  rules → no decider takes the runtime as an argument, so this cannot happen by
  accident; a task greps for it anyway.
- **The readout getting long** with fourteen checks per agent → only failing
  checks are named, and a passing verdict says only that it passed.
- **Findings surviving a round they do not describe** → cleared in
  `requestRound`, with a test.
- **Somebody later adding the checks to the event** because they are now easy to
  reach → the design says why that is the log change's call; the proposal says
  it too.

## Migration Plan

None. Nothing persists, nothing ships, no existing behaviour changes: a reader
is added to an interface and a page prints more.

## Open Questions

- **Whether the hash-chained log records the checks.** Deliberately left to the
  log change, as above.
- Whether a screen will eventually want a history of attempts per agent. Already
  a deferred question in the handoff; nothing here forecloses it.
