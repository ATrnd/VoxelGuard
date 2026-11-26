# Proposal

## Why

Real verification needs the browser and the server to agree on what a
verification result is. Today that type lives in `web/src/game/verification.ts`,
where the server cannot reach it — and the server workspace is deliberately
outside the web layers.

This is the obligation `server-foundation` recorded rather than guessed: share
the vocabulary without copying it. **It is the first slice of three**, and it is
deliberately the dull one — a move, a lint rule, and no new behaviour. Doing it
alone means the change that adds the real badge check starts from a green base,
and a failure there is a verification bug rather than a refactor bug.

### The three slices

1. **This change** — `@voxel-guard/shared-types`: the vocabulary both sides import,
   and the lint carve-out that stops it leaking into layers that should not hold
   it. No behaviour changes; all 270 tests keep passing **unedited**.
2. **`verification-server`** — the endpoint, the Concordium badge check, the
   four outcomes, and the individual checks as plain data. Waiting on the badge
   check's real surface.
3. **`verification-web-port`** — the verification port in `services` that calls
   the endpoint, with a network failure becoming `unavailable`.

## What Changes

- **A third workspace, `packages/shared-types`**, published as
  `@voxel-guard/shared-types`.
- **It ships no JavaScript at all.** Types only, so "no logic, no runtime code"
  is not a rule anyone has to remember: there is nothing to import at runtime,
  and a value import fails to resolve. See design.md.
- **It imports nothing** — not from `web`, not from `server`, not from npm.
- **`VerificationResult` moves there**, not copied. `web/src/game` re-exports it,
  so every existing importer keeps working with no edit.
- **`AgentTokenId` moves there** too: it is what the server's endpoint will take.
  The branded ids that only the game uses — `AgentId`, `ServiceId`, `OrderRef`,
  `Amount` — stay where they are.
- **The converters stay in `game`.** `toAgentTokenId` is a function, and a
  types-only package cannot hold one. The game keeps it; the server narrows its
  own input when it validates it.
- **A deny-then-allow lint carve-out**, written like the existing `three` rule:
  the package is forbidden by default and allowed from `game`, `services` and
  `dev` only. `ui`, `scene`, `assets` and `shared` get the vocabulary through
  `game`, as they do today.

Out of scope: the endpoint, the badge check, the web port, and the `checks`
field that the result will gain in slice 2. Nothing here changes what the game
does.

## Three rules agreed for the feature, recorded here so they are not lost

All three are **slice 2's** to implement; they are written down now because they
shape what this package will come to hold.

1. **An unreachable card means `unavailable`, never `villain`.** If the agent's
   card cannot be fetched — the host is down, or the card was removed — the
   result is `unavailable` with a reason. From outside, an outage and a deleted
   card look identical, and the project's oldest rule is that a failure to run
   the check is never a verdict about the agent. The player can retry.
2. **A result carries the individual checks as plain data** — each check's name
   and whether it passed — so the Agent Card can later show them ticking off and
   say *why* an agent failed. An `unavailable` result carries no checks that
   imply a verdict. **This is what will be added to this package in slice 2**:
   the check type belongs to the shared vocabulary, because both the server that
   produces it and the browser that will display it must agree on it.
3. **The endpoint accepts only the agent's claimed token, or none.** Any other
   field — a role, an outcome, a set of checks — is rejected. A player can never
   send in a verdict; the server decides, as the core rules require.

## Why a lint rule is needed at all, and what it is for

`server-foundation` found this while planning and it is the whole reason the
carve-out exists: `eslint.config.mjs` opens externals up first
(`allow: { to: { module: { origin: ['external', 'core'] } } }`), so a workspace
package is **already importable by every layer**. Sharing the types needs no
rule. Keeping the layer discipline does — otherwise `ui` could reach for a
payment result directly, which is exactly what the layers exist to prevent.

## Capabilities

### New Capabilities

- `shared-types`: the vocabulary the browser and the server must agree on —
  where it lives, that it holds types and no logic, that it depends on nothing,
  and which layers may hold it.

### Modified Capabilities

None. No requirement about agents, verification, rounds or the server changes:
the same type, in a different file, re-exported from where it was. The specs
describe behaviour, and no behaviour moves.

## Impact

- **Code**: a new `packages/shared-types` workspace; `VerificationResult` and
  `AgentTokenId` removed from `web/src/game/verification.ts` and
  `web/src/game/agent.ts` and re-exported there from the package; one policy
  added to `eslint.config.mjs`; `workspaces` in the root `package.json` gains
  the new path. **No test file changes, and no `server/` changes** — the server
  gains the dependency in slice 2, when it has something to use it for.
- **Dependencies**: none added from npm. One internal workspace dependency,
  `web` → `@voxel-guard/shared-types`.
- **Risk**: this is a refactor across 7 files that import the moved types, which
  is why it is its own change and why the completion bar is all 270 tests
  passing with no test edited.
- **Later changes**: the server takes the same dependency in slice 2; the
  `checks` type is added to this package there; payment and delivery results
  move here when something outside `web` needs them.

### Recorded assumptions

- **`RevealingVerificationResult` stays in `game`.** It exists to stop an outage
  reaching `revealRole`, which is a game rule. Contracts holds the wire
  vocabulary, not the game's protections.
- **`AgentRole` stays in `game`.** The result type spells its roles out as
  literals, so nothing needs the alias moved.
- **The name was changed before any of it was built.** The first draft called
  this `@voxel-guard/contracts`, which reads as *smart contracts* in a
  Concordium project — the opposite of what it is. It is `@voxel-guard/shared-types`,
  the capability is `shared-types`, and the change is `shared-types-package` so
  a change and a spec never share a name.
- **The brand helper is duplicated, deliberately.** `Branded` lives in
  `web/src/shared`, which the package may not import. Rather than move it — and
  make the layer that imports nothing depend on a package — `shared-types` declares
  its own phantom brand. Each id is still defined exactly once, so nothing
  becomes ambiguous; see design.md for the one trap this leaves.

### Open decisions, left open

- **Whether the server caches verification results** belongs to slice 2.
  Nothing here assumes an answer.
