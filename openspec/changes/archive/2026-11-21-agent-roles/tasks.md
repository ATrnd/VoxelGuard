# Tasks

## 1. Identifiers and roles

- [x] 1.1 Add `web/src/game/agent.ts` defining the branded `AgentId` and
      `AgentTokenId` types and their plain branding constructors; verify
      `npm run typecheck` passes
- [x] 1.2 Add the `AgentRole` string literal union (`'legit' | 'villain' |
      'stranger'`); verify `npm run typecheck` passes and that no `enum`
      keyword appears in the file
- [x] 1.3 Prove the two identifier kinds are not interchangeable: temporarily
      pass an `AgentTokenId` where an `AgentId` is expected, confirm `tsc`
      rejects it, record the error text in the change, then delete the
      temporary code and verify `npm run typecheck` passes again

## 2. Role knowledge and the agent record

- [x] 2.1 Add the role-knowledge discriminated union with its two variants
      (not established; established carrying an `AgentRole`); verify
      `npm run typecheck` passes
- [x] 2.2 Prove an unverified agent has no readable role: temporarily read the
      role without narrowing the discriminant, confirm `tsc` rejects it, then
      delete the temporary code and verify `npm run typecheck` passes
- [x] 2.3 Add the read-only `Agent` record (game-side id, display name,
      claimed service, claimed token id as `AgentTokenId | null`, role
      knowledge), with every field `readonly`; verify `npm run typecheck`
      passes
- [x] 2.4 Add a unit test asserting a stranger's claimed token id is `null`
      rather than a blank or stand-in value, and that an agent that claims a
      token carries it alongside name and claimed service; verify
      `npm run test` passes

## 3. Pure helpers and their tests

- [x] 3.1 Add the helper reporting whether an agent's role has been
      established; verify `npm run test` passes with cases for both the
      not-established and established states
- [x] 3.2 Add the helper reporting whether an agent is legit; verify
      `npm run test` passes with cases for established-legit (yes),
      established-villain and established-stranger (no), and
      not-yet-established (no)
- [x] 3.3 Add a unit test asserting a change to an agent produces a new value
      and leaves the original reading exactly as before; verify
      `npm run test` passes

## 4. Wire-up and integration check

- [x] 4.1 Re-export the new types and helpers from `web/src/game/index.ts`,
      leaving the placeholder `GuardState` in place; verify `npm run typecheck`
      passes
- [x] 4.2 Confirm no reveal or role-setting function exists anywhere in the
      change: grep the new module for any function returning the established
      variant and verify there is none
- [x] 4.3 Confirm `game` still imports nothing but `shared`: verify
      `npm run lint` passes with the boundaries rules unchanged
- [x] 4.4 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Compiler output from the temporary probes in tasks 1.3 and 2.2, recorded before
the probe files were deleted.

Task 1.3 — the two identifier kinds are not interchangeable, and a plain string
is neither:

```
error TS2345: Argument of type 'AgentTokenId' is not assignable to parameter of type 'AgentId'.
  Types of property '[brand]' are incompatible.
    Type '"AgentTokenId"' is not assignable to type '"AgentId"'.
error TS2322: Type 'AgentTokenId' is not assignable to type 'AgentId'.
error TS2322: Type 'string' is not assignable to type 'AgentId'.
```

The same probe's correct call, `needsAgentId(toAgentId('agent-1'))`, produced no
error.

Task 2.2 — an unverified agent has no role to read:

```
error TS2339: Property 'role' does not exist on type 'AgentRoleKnowledge'.
  Property 'role' does not exist on type '{ readonly kind: "unestablished"; }'.
```

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
