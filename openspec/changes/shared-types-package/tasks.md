# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

The bar for this whole change: **all 270 tests pass and not one test file is
edited.** If a test needs changing, the re-export is wrong.

## 1. The workspace, shipping nothing runnable

- [ ] 1.1 Add `packages/shared-types` with a `package.json` named
      `@voxel-guard/shared-types`, private, `"exports": { ".": { "types":
      "./src/index.ts" } }` and **no `main`, no `module`, no build script**, so
      there is no JavaScript to import; add the path to the root `workspaces`
      and verify `npm install` links it
- [ ] 1.2 Add `packages/shared-types/tsconfig.json` extending
      `tsconfig.base.json`, and a README saying what the package is for, that it
      holds types only, which brands it owns, and that it depends on nothing;
      verify `npm run typecheck` passes
- [ ] 1.3 Confirm it depends on nothing: verify its `package.json` has no
      `dependencies`, `devDependencies` or `peerDependencies`, and that no file
      in it imports anything at all
- [ ] 1.4 Prove nothing runnable can be imported from it: add a value export
      temporarily, confirm a consumer importing it fails to resolve at runtime,
      record the error in the change, then remove it and verify
      `npm run check` passes — **commit or stash before this probe**

## 2. The vocabulary itself

- [ ] 2.1 Add `packages/shared-types/src/branded.ts` with the package's own phantom
      brand, documenting in a comment that it is deliberately separate from
      `web/src/shared`'s and that each id is branded in exactly one place;
      verify `npm run typecheck` passes
- [ ] 2.2 Move `VerificationResult` into `packages/shared-types/src/verification.ts`
      — the same three-outcome shape, unchanged — and `AgentTokenId` into
      `packages/shared-types/src/ids.ts`; verify `npm run typecheck` passes
- [ ] 2.3 Export both from `packages/shared-types/src/index.ts`; verify
      `npm run typecheck` passes
- [ ] 2.4 Confirm no id is branded twice: grep `web/src` and `packages` for each
      id name and verify `AgentTokenId` is declared only in `shared-types`, and
      `AgentId`, `ServiceId`, `OrderRef` and `Amount` only in `web/src/game`

## 3. The move, invisible to everything that used it

- [ ] 3.1 Replace the declaration in `web/src/game/verification.ts` with a
      re-export of `VerificationResult` from the package, keeping
      `RevealingVerificationResult` and `VerificationResultIsRecordable` where
      they are — the recordability proof still belongs to `game`; verify
      `npm run typecheck` passes
- [ ] 3.2 Replace the declaration in `web/src/game/agent.ts` with a re-export of
      `AgentTokenId` from the package, keeping `toAgentTokenId` there because a
      types-only package cannot hold a function; verify `npm run typecheck`
      passes
- [ ] 3.3 Add `@voxel-guard/shared-types` to `web`'s dependencies as a workspace
      dependency; verify `npm install` succeeds and `npm run typecheck` passes
- [ ] 3.4 Verify `npm run test` passes with **no test file edited**: confirm
      `git diff --stat -- 'web/src/**/*.test.ts'` is empty and all 270 tests
      pass
- [ ] 3.5 Confirm the public surface is unchanged: verify that
      `VerificationResult` and `AgentTokenId` are still reachable from
      `web/src/game/index`, and that the four files importing the result and the
      seven importing the token id are untouched

## 4. The carve-out, and that it bites

- [ ] 4.1 Add the deny-then-allow policy for `@voxel-guard/shared-types` to
      `externalPolicies` in `eslint.config.mjs` — denied by default, allowed from
      `game`, `services` and `dev` — leaving the `three` rule and the layer
      policies untouched; verify `npm run lint` passes
- [ ] 4.2 Prove the deny bites: temporarily import the package from
      `web/src/ui/`, confirm `npm run lint` refuses it, record the error text in
      the change, then delete the import and verify `npm run lint` passes —
      **commit or stash before this probe**
- [ ] 4.3 Prove the allow works: confirm `services` and `dev` already reach the
      moved types through `game` and that a direct import from `services` is
      permitted — add one temporarily, confirm lint is clean, then remove it
- [ ] 4.4 Prove a forgotten layer is refused rather than allowed: temporarily
      import the package from `web/src/shared/`, confirm `npm run lint` refuses
      it, record the error, then delete it and verify `npm run lint` passes
- [ ] 4.5 Confirm the carve-out did not widen anything else: verify
      `npm run lint` passes with the boundaries rules otherwise unchanged, and
      that `three` is still confined to `scene` and `assets`

## 5. Resolution under both module systems

- [ ] 5.1 Confirm the package resolves from `web` (`moduleResolution: bundler`):
      verify `npm run typecheck --workspace @voxel-guard/web` passes and that
      `boundaries/no-unknown-dependencies` does not report the import as unknown
- [ ] 5.2 Confirm it resolves from `server` (`moduleResolution: nodenext`, the
      strict one about `exports`): add a throwaway `import type` in
      `server/src`, verify `npm run typecheck` passes, then remove it — **if
      `nodenext` rejects a `types`-only export map, stop and report it rather
      than working around it**, because slice 2 depends on this working
- [ ] 5.3 Confirm the production web build is unaffected: verify `npm run build`
      exits 0 and that `@voxel-guard/shared-types` appears nowhere in `web/dist`,
      since type-only imports erase entirely

## 6. Integration checks

- [ ] 6.1 Confirm nothing out of scope crept in: grep the package for the words
      checks, badge, endpoint, payment and delivery, and verify there are no
      matches — the check type and everything else belong to slice 2, even
      though the check type will land in this package when it arrives
- [ ] 6.2 Confirm the server is untouched: verify `git diff --stat server/` is
      empty
- [ ] 6.3 Confirm the layer rules still hold: verify `scene` and `ui` import
      nothing from `services`, and that nothing outside `main.ts` imports `dev`
- [ ] 6.4 Run `npm run check` and verify it exits 0 across all three workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the shared-types obligation is discharged, which brands
  the package owns, and that slice 2 (`verification-server`) is next and needs
  the badge check's real surface before it can be planned.
