# Design

## Context

See proposal.md — Why. The relevant current state is small: `web/src/game`
holds only a placeholder (`GuardState`) written during repo setup to exercise
the import boundaries, and `web/src/shared` holds `PROJECT_NAME` and `clamp`.
There is no existing agent model to fit into.

Two existing constraints shape the approach:

- `game` may import only `shared`, enforced by `eslint-plugin-boundaries`. The
  types defined here therefore cannot reference anything from `services`, and
  cannot reach Concordium or the server.
- The repo compiles with `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes` and `verbatimModuleSyntax`. The last two change
  what the idiomatic choice is for an absent field (see Decisions).

## Goals / Non-Goals

**Goals:**

- Make "this agent's role is not established yet" a state a caller cannot read
  a role out of, rather than a convention.
- Make the two identifier kinds non-substitutable at compile time with no
  runtime cost.
- Keep every helper pure and directly unit-testable.

**Non-Goals:**

- Enforcing the "only a verification result establishes a role" rule through a
  mechanism the type system guarantees in isolation (see the trade-off below).
- Any file outside `web/src/game`.

## Decisions

### Role knowledge is a discriminated union, not a nullable role

Model what the game knows as two variants — not established, and established
carrying the role — discriminated on a literal `kind` field.

Alternatives considered:

- `role: AgentRole | null`. Rejected: `null` reads as "no role" rather than "not
  yet known", and every call site must remember which it means.
- An optional `role?: AgentRole`. Rejected for the same reason, plus it makes
  absence a missing property rather than a state.
- A `verified: boolean` beside a `role`. Rejected: it permits the invalid
  combination `verified: false` with a role present, which is exactly the
  mistake this change exists to prevent.

The union makes the unverified case unreadable: there is no `role` property to
access until the discriminant narrows, so the compiler rejects reading a role
from an unverified agent.

### Branded types via an intersection with a unique-symbol-keyed property

`AgentId` and `AgentTokenId` are `string` intersected with a declared, never
exported marker property keyed by a unique symbol. Branding costs nothing at
runtime (the values stay plain strings) while making the two nominally
distinct, so passing one where the other belongs fails to compile.

Alternatives considered:

- Plain `type AgentId = string`. Rejected: structurally identical, so the
  requirement that they cannot be swapped would be unenforceable.
- Wrapper classes or single-field objects. Rejected: runtime cost, and
  serialization noise at the eventual server boundary for no added safety.

### String literal unions, not enums

`AgentRole` is `'legit' | 'villain' | 'stranger'`. Required by the project's
working rules, and independently preferable: a union has no runtime emit, and
the values serialize as themselves across the eventual server boundary.

### An absent claimed token is `null`, not an optional property

`exactOptionalPropertyTypes` is enabled, which makes `?:` and `| undefined`
meaningfully different and easy to get subtly wrong. More importantly, a
stranger having no on-chain record is meaningful data, not a field someone
forgot to set — so it should be present and explicitly empty.

### The established variant is a plain readonly record, and the rule is enforced by shipping no producer

This change defines the established variant but provides no function that
returns one. The "only a verification result establishes a role" requirement is
met by there being exactly one producer once the verification result type
exists, not by making the value impossible to construct.

Alternative considered: brand the established variant too, so only a factory
taking a verification result could mint it. Rejected for now — it would make
the "is this agent legit" helper untestable until the later change (no test
could build an established agent without a brand escape hatch), and adding such
an escape hatch is precisely the temporary shortcut this change is meant to
avoid. See Risks.

### One module, re-exported from the layer index

Everything lands in `web/src/game/agent.ts` with `web/src/game/agent.test.ts`
beside it, re-exported from `web/src/game/index.ts`. The whole module is well
under a hundred lines; splitting roles, identifiers and helpers across files
buys nothing yet. Splitting is cheap later because the re-export keeps the
import path stable.

Note that this module needs nothing from `shared`, which satisfies the boundary
rule — `game` is permitted to import `shared`, not required to.

## Risks / Trade-offs

- **The established variant is structurally constructible, so code inside
  `game` could in principle build one without a verification result** → The
  spec states the rule as a requirement, and this change ships no producer at
  all, so there is nothing to misuse yet. When the reveal helper lands it is
  the single producer, and review has one obvious place to look. Lint cannot
  express this; accepting that is the cost of keeping the helpers testable now.
- **The claimed token's underlying representation is a guess** → It is a
  branded opaque string, so if Concordium's encoding turns out to be numeric or
  hex, only the brand's base type and the boundary conversion change; no call
  site in `game` is affected.
- **The placeholder `GuardState` stays in `game/index.ts`** → Mildly confusing
  to a reader expecting only agent types. Left alone deliberately: removing it
  is unrelated to this change and belongs with real game state.

## Open Questions

- The canonical on-chain encoding of an agent token id (and whether token 1309
  is a decimal id or a hex CIS-2 token id). Safely deferrable: it is settled by
  the change that first talks to the agent registry, and it changes neither
  these requirements nor the task breakdown — only the base type behind the
  brand and a conversion that will live outside `game`.
