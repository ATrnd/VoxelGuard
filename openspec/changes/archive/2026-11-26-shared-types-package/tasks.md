# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

The bar for this whole change: **all 270 tests pass and not one test file is
edited.** If a test needs changing, the re-export is wrong.

## 1. The workspace, shipping nothing runnable

- [x] 1.1 Add `packages/shared-types` with a `package.json` named
      `@voxel-guard/shared-types`, private, `"exports": { ".": { "types":
      "./src/index.ts" } }` and **no `main`, no `module`, no build script**, so
      there is no JavaScript to import; add the path to the root `workspaces`
      and verify `npm install` links it
- [x] 1.2 Add `packages/shared-types/tsconfig.json` extending
      `tsconfig.base.json`, and a README saying what the package is for, that it
      holds types only, which brands it owns, and that it depends on nothing;
      verify `npm run typecheck` passes
- [x] 1.3 Confirm it depends on nothing: verify its `package.json` has no
      `dependencies`, `devDependencies` or `peerDependencies`, and that no file
      in it imports anything at all
- [x] 1.4 Prove nothing runnable can be imported from it: add a value export
      temporarily, confirm a consumer importing it fails to resolve at runtime,
      record the error in the change, then remove it and verify
      `npm run check` passes — **commit or stash before this probe**

## 2. The vocabulary itself

- [x] 2.1 Add `packages/shared-types/src/branded.ts` with the package's own phantom
      brand, documenting in a comment that it is deliberately separate from
      `web/src/shared`'s and that each id is branded in exactly one place;
      verify `npm run typecheck` passes
- [x] 2.2 Move `VerificationResult` into `packages/shared-types/src/verification.ts`
      — the same three-outcome shape, unchanged — and `AgentTokenId` into
      `packages/shared-types/src/ids.ts`; verify `npm run typecheck` passes
- [x] 2.3 Export both from `packages/shared-types/src/index.ts`; verify
      `npm run typecheck` passes
- [x] 2.4 Confirm no id is branded twice: grep `web/src` and `packages` for each
      id name and verify `AgentTokenId` is declared only in `shared-types`, and
      `AgentId`, `ServiceId`, `OrderRef` and `Amount` only in `web/src/game`

## 3. The move, invisible to everything that used it

- [x] 3.1 Replace the declaration in `web/src/game/verification.ts` with a
      re-export of `VerificationResult` from the package, keeping
      `RevealingVerificationResult` and `VerificationResultIsRecordable` where
      they are — the recordability proof still belongs to `game`; verify
      `npm run typecheck` passes
- [x] 3.2 Replace the declaration in `web/src/game/agent.ts` with a re-export of
      `AgentTokenId` from the package, keeping `toAgentTokenId` there because a
      types-only package cannot hold a function; verify `npm run typecheck`
      passes
- [x] 3.3 Add `@voxel-guard/shared-types` to `web`'s dependencies as a workspace
      dependency; verify `npm install` succeeds and `npm run typecheck` passes
- [x] 3.4 Verify `npm run test` passes with **no test file edited**: confirm
      `git diff --stat -- 'web/src/**/*.test.ts'` is empty and all 270 tests
      pass
- [x] 3.5 Confirm the public surface is unchanged: verify that
      `VerificationResult` and `AgentTokenId` are still reachable from
      `web/src/game/index`, and that the four files importing the result and the
      seven importing the token id are untouched

## 4. The carve-out, and that it bites

- [x] 4.1 Make only the right layers able to hold it. **The planned mechanism
      did not work**: a deny/allow on `module.source`, written like the `three`
      rule, is silently ignored because npm links the package to a path inside
      the project that `boundaries` sees as neither element nor external. What
      works is naming it as an element — add it to `boundaries/include` and
      `boundaries/elements`, then add `shared-types` to the allow list of
      `game`, `services` and `dev`, so `default: 'disallow'` does the denying;
      verify `npm run lint` passes
- [x] 4.2 Prove the deny bites: temporarily import the package from
      `web/src/ui/`, confirm `npm run lint` refuses it, record the error text in
      the change, then delete the import and verify `npm run lint` passes —
      **commit or stash before this probe**
- [x] 4.3 Prove the allow works: confirm `services` and `dev` already reach the
      moved types through `game` and that a direct import from `services` is
      permitted — add one temporarily, confirm lint is clean, then remove it
- [x] 4.4 Prove a forgotten layer is refused rather than allowed: temporarily
      import the package from `web/src/shared/`, confirm `npm run lint` refuses
      it, record the error, then delete it and verify `npm run lint` passes
- [x] 4.5 Confirm the carve-out did not widen anything else: verify
      `npm run lint` passes with the boundaries rules otherwise unchanged, and
      that `three` is still confined to `scene` and `assets`

## 5. Resolution under both module systems

- [x] 5.1 Confirm the package resolves from `web` (`moduleResolution: bundler`):
      verify `npm run typecheck --workspace @voxel-guard/web` passes and that
      `boundaries/no-unknown-dependencies` does not report the import as unknown
- [x] 5.2 Confirm it resolves from `server` (`moduleResolution: nodenext`, the
      strict one about `exports`): add a throwaway `import type` in
      `server/src`, verify `npm run typecheck` passes, then remove it — **if
      `nodenext` rejects a `types`-only export map, stop and report it rather
      than working around it**, because slice 2 depends on this working
- [x] 5.3 Confirm the production web build is unaffected: verify `npm run build`
      exits 0 and that `@voxel-guard/shared-types` appears nowhere in `web/dist`,
      since type-only imports erase entirely

## 6. Integration checks

- [x] 6.1 Confirm nothing out of scope crept in: grep the package for the words
      checks, badge, endpoint, payment and delivery, and verify there are no
      matches — the check type and everything else belong to slice 2, even
      though the check type will land in this package when it arrives
- [x] 6.2 Confirm the server is untouched: verify `git diff --stat server/` is
      empty
- [x] 6.3 Confirm the layer rules still hold: verify `scene` and `ui` import
      nothing from `services`, and that nothing outside `main.ts` imports `dev`
- [x] 6.4 Run `npm run check` and verify it exits 0 across all three workspaces

## Verification evidence

**Task 1.4 — nothing runnable can be imported.** A value export added
temporarily, then imported at runtime from each workspace:

```
Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: No "exports" main defined in
  node_modules/@voxel-guard/shared-types/package.json
  imported from web/probe-runtime.mjs        (and from server/, identically)
```

The function existed in the source and was unreachable from both sides. That is
the no-logic rule holding structurally rather than by review.

**Task 4.1 — the planned mechanism did not work, and the probe found it.**
Written like the `three` rule, `ui` imported the package and **lint stayed
silent**: npm links a workspace package into `node_modules`, so the specifier
resolves inside the project but outside `boundaries/include`, and the plugin
skipped it as neither element nor external — `no-unknown-dependencies` did not
fire either. Naming it as an element fixed it, and is stronger: `default:
'disallow'` does the denying, so a layer added later is refused without anybody
remembering to deny it.

**Tasks 4.2–4.4 — all five directions, after the fix:**

```
ui        → error  no policy allowing … type "ui" to … "shared-types"
scene     → error  no policy allowing … type "scene" to … "shared-types"
shared    → error  no policy allowing … type "shared" to … "shared-types"
services  → clean (allowed)
dev       → clean (allowed)
```

`shared` is the one worth noting: it is refused precisely because it was never
named, which is the "nothing is permitted by being forgotten" requirement.

**Task 2.4 — each id branded exactly once:**

```
AgentTokenId  packages/shared-types/src/ids.ts
AgentId       web/src/game/agent.ts
ServiceId     web/src/game/ids.ts
OrderRef      web/src/game/ids.ts
Amount        web/src/game/ids.ts
```

**Task 5.2 — `nodenext` accepts a `types`-only export map.** The stop-gate this
change carried for slice 2: a throwaway `import type` in `server/src`
typechecked at exit 0 under `moduleResolution: nodenext`. Probe and the
dependency both removed afterwards, so `git diff -- server/` is empty.

**Tasks 1.3 / 5.3 / 6.x** — the package declares no `dependencies`,
`devDependencies` or `peerDependencies` and imports only its own three files;
`web/dist` mentions it in 0 files, because type-only imports erase; `scene` and
`ui` import nothing from `services`; `npm run check` exits 0 across all three
workspaces.

**The bar for this change, met:** 270 tests pass and
`git diff -- '**/*.test.ts'` is empty across the whole change.

### Deviations worth noting

- **Task 4.1's mechanism changed**, as above. The requirement did not: only
  `game`, `services` and `dev` can hold the shared types, and a new layer is
  refused by default.
- **The boundaries rule block now also covers `packages/shared-types/src`**,
  which it must for the element to exist. That block sets browser globals; the
  package has no runtime code, so nothing is affected.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the shared-types obligation is discharged, which brands
  the package owns, and that slice 2 (`verification-server`) is next and needs
  the badge check's real surface before it can be planned.
