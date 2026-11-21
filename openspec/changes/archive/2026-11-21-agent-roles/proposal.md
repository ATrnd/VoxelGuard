# Proposal

## Why

The round turns on one question: can the player trust this agent? Steps 3 to 5
(Pick an agent, Verify, Pay) all depend on the game core knowing who an agent
claims to be and, separately, whether its real role has been established yet.
Nothing in the codebase models that distinction today, so every later change —
verification, payment gating, the Agent Card — would have to invent its own
shape for it and risk the one mistake that breaks the game's promise: showing
or acting on a role the player has not actually verified.

Defining the types first, with the hidden-until-verified rule built into the
type rather than enforced by convention, makes that mistake hard to write.

## What Changes

- A new `web/src/game` module defining what an agent is: a game-side id, a
  display name, the service it claims to offer, its claimed on-chain agent
  token id (absent for a stranger), and what the game knows about its role.
- Role knowledge is modelled explicitly as two states — not yet established,
  or established with a role — so "unverified" is a value the type system
  forces callers to handle, never a null or a default role.
- The three roles an agent can turn out to be: `legit`, `villain`, `stranger`,
  as a string literal union.
- Distinct, non-interchangeable types for the game-side agent id and the
  on-chain agent token id, so one can never be passed where the other belongs.
- Agent values are immutable; any later change to an agent produces a new value.
- Two small pure helpers — whether an agent's role has been established, and
  whether it is legit — each with a unit test.
- **No reveal function in this change.** Establishing a role requires a
  verification result, whose type arrives with the service interfaces change;
  the helper that consumes it ships then. This change deliberately leaves no
  temporary way to set a role, so there is no shortcut to remove later.

Out of scope, and deliberately absent: the player (not an agent), any state
machine, services, UI, Concordium calls, and anything visual. The agents'
starting look stays an open decision and is not represented in these types.

## Capabilities

### New Capabilities

- `agent-identity`: what an agent is to the game core — its stable identity,
  what it claims about itself, and what the game currently knows about its
  true role, including the rule that the role stays unestablished until a
  verification result says otherwise. Future requirements about revealing a
  role and linking an agent to its on-chain record belong to this capability.

### Modified Capabilities

None. This is the project's first spec.

## Impact

- **Code**: new files under `web/src/game/` plus their unit tests; `game`
  imports only `shared`, matching the boundaries lint already enforces. No
  other layer is touched, so `services`, `scene`, `ui`, `assets` and `dev` are
  unaffected.
- **Dependencies**: none added.
- **Scaffold**: the placeholder `GuardState` / `createGuardState` in
  `web/src/game/index.ts`, written only to exercise the lint boundaries during
  repo setup, is left in place by this change and removed when real game state
  arrives.
- **Later changes**: the service interfaces change adds the verification result
  type and the reveal helper against these types; payment gating reads role
  knowledge rather than deciding it.

### Recorded assumptions

Minor modelling calls made here rather than deferred; each is reversible in one
place and none touches the open decisions.

- The on-chain agent token id is a branded opaque string in the game core. The
  game must not encode how Concordium represents a token, so the canonical
  encoding and any parsing live at the service boundary in a later change.
- An absent token id is an explicit `null` field rather than an optional
  property, because `exactOptionalPropertyTypes` is enabled and the absence is
  meaningful data (a stranger has no on-chain record), not a missing field.
- The branded id constructors are plain and total: they brand a string without
  validating it. Validation is a behavior that would need its own requirement,
  and belongs with whatever change first has a real source of ids.
