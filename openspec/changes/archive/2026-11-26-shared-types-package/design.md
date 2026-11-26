# Design

## Context

See proposal.md — Why. What shapes the approach, all of it observed:

- **`VerificationResult` is imported from four files** —
  `game/verification.test.ts`, `game/verification.ts`, `dev/fake-services.ts`,
  `services/round-runtime.ts` — and `AgentTokenId` from seven. Most reach it
  through `game/index.ts`, which re-exports `export * from './verification'`.
  That re-export is what lets the move be invisible.
- **`Branded` and `JsonValue` live in `web/src/shared/index.ts`**, and `shared`
  is the layer whose policy is `['shared']` — it may import nothing but itself.
- **The recordability proof is in `game`**:
  `type VerificationResultIsRecordable = AssertRecordable<VerificationResult>`,
  where `AssertRecordable<T extends JsonValue>` needs `JsonValue` from `shared`.
- **Externals are allowed everywhere by default** in `eslint.config.mjs`, then
  `three` is denied and allowed back for two layers. A workspace package is an
  external import, so it is already permitted everywhere.
- **The two workspaces differ in module resolution**: `web` uses `bundler`,
  `server` uses `nodenext`. Anything this package exports has to satisfy both.

## Goals / Non-Goals

**Goals:**

- One definition of each shared answer, reachable from both sides.
- Make "no logic" structural rather than remembered.
- Leave every existing file and test untouched.
- Keep the layer discipline that externals-are-allowed would otherwise bypass.

**Non-Goals:**

- No build step, no bundling, no published artefact.
- Not a dumping ground: only what both sides must agree on moves. `AgentId`,
  `ServiceId`, `OrderRef` and `Amount` stay in `game`.
- No `checks` field yet — that is slice 2, where there is something to produce
  it.
- No `server` changes. It takes the dependency when it has a use for it.

## Decisions

### The package ships no JavaScript, which is what makes "no logic" hold

`packages/shared-types/package.json` points only at TypeScript source:

```json
{
  "name": "@voxel-guard/shared-types",
  "private": true,
  "type": "module",
  "exports": { ".": { "types": "./src/index.ts" } }
}
```

No `main`, no `module`, no `dist`, no build script. Consumers use
`import type`, which `verbatimModuleSyntax` already forces them to write
explicitly and which erases completely at compile time.

The payoff: **a value cannot be added to this package usefully.** Write a
function in it and nothing can import it at runtime — there is no JavaScript to
load. The rule "types and plain data shapes only, no logic, no runtime code" is
therefore enforced by the absence of an entry point rather than by review. That
is the same move as the game core's branded ids and the server's
value-less `Problem` type: make the mistake impossible rather than forbidden.

*Alternative considered:* a built package with `dist/index.js` and `.d.ts`.
Rejected — it adds a build step to the critical path of every check, and it
would make runtime code possible, which is the one thing this package must not
allow.

### The brand helper is duplicated, and here is the trap it leaves

`AgentTokenId` is `Branded<string, 'AgentTokenId'>`, and `Branded` is in
`web/src/shared` — which the package may not import, and which may itself import
nothing. So `shared-types` declares its own phantom brand, four lines, identical in
shape.

**The trap, stated plainly:** two `declare const brand: unique symbol`
declarations produce two incompatible brands. `Branded<string, 'AgentId'>` from
`shared` and a same-spelled type from `shared-types` would **not** be assignable to
each other. That is harmless today because every id is defined exactly once — the
ones in `shared-types` are not redefined in `shared`, and vice versa. It would stop
being harmless if somebody re-branded an existing id in the other place, so the
package's own documentation says which brands it owns, and a task greps that no
id is branded twice.

*Alternatives considered:* moving `Branded` into `shared-types` and having `shared`
re-export it — rejected because it makes the layer that imports nothing depend
on a package, for a four-line type. Exporting the ids as plain `string` —
rejected because it throws away the protection that made them branded.

### `game` re-exports what moved, so nothing else is edited

`game/verification.ts` and `game/agent.ts` keep their public surface:

```ts
// game/verification.ts
export type { VerificationResult } from '@voxel-guard/shared-types';
```

`game/index.ts` already does `export * from './verification'`, so every
importer — including `services` and `dev`, which may not import the package's
siblings but may import `game` — is unaffected. **No test file changes**, which
is the completion bar for this change.

`RevealingVerificationResult` is still derived in `game`
(`Exclude<VerificationResult, { outcome: 'unavailable' }>`), and
`VerificationResultIsRecordable` still lives there too — it needs `JsonValue`
from `shared`, and proving the moved type is still recordable is exactly what
`game` should keep asserting.

### The converters stay behind

`toAgentTokenId` is a function, so it cannot live in a package with no runtime.
It stays in `game/agent.ts`, which now imports the type it brands from
contracts. The server does not need it: slice 2 validates its input and narrows
there, the same way `config.ts` already narrows `CCD_NETWORK`.

### The package is a boundaries *element*, not an external module

**The plan's first mechanism did not work, and the probe is what found it.**
Writing it like the `three` rule — `disallow` then `allow` on `module.source` —
looked right and did nothing at all: `ui` imported the package and lint stayed
silent. The reason is that npm links a workspace package into `node_modules`,
so the specifier resolves to a path **inside the project** but outside
`boundaries/include`. The plugin classified it as neither a local element nor an
external module and skipped it, and `no-unknown-dependencies` did not fire
either.

What works is naming it as an element of its own:

```js
'boundaries/include': ['web/src/**/*.ts', 'packages/shared-types/src/**/*.ts'],
'boundaries/elements': [ …, { type: 'shared-types', pattern: 'packages/shared-types' } ],
```

and then adding `shared-types` to the allow list of `game`, `services` and
`dev`, exactly like any other layer.

This is **stronger** than the source-matching version rather than a compromise:
`default: 'disallow'` does the denying, so deny-then-allow comes for free and a
layer added later is refused until somebody names it — which is what the
requirement asks for. It also produces the plugin's own message rather than a
hand-written one.

`services` is in the list because it implements the verification port in slice
3; `dev` because the stand-ins already produce `VerificationResult`. `ui`,
`scene`, `assets` and `shared` are not: they receive shared answers through
`game`, as they do today.

The package's own policy is `['shared-types', ['shared-types']]` — it may import
itself and nothing else, which enforces "depends on nothing" from the other
direction too.

### Resolution has to satisfy two module systems, so it gets probed

`web` resolves with `bundler`, `server` with `nodenext`, and `nodenext` is the
strict one about `exports`. A `types`-only condition is legal for a
type-only import under both, but "legal" is not "verified": a task imports the
package from each workspace and runs `tsc`, before anything depends on it
working. The server probe is a throwaway — the server takes the dependency for
real in slice 2.

Also unverified until run: `boundaries/no-unknown-dependencies` is on, and the
plugin resolves imports through `web/tsconfig.json`. A workspace package
symlinked into `node_modules` should resolve, but if it comes back `unknown`
that rule fails the build, so it is checked in the same task.

## Risks / Trade-offs

- **A refactor touching seven importers** → the completion bar is all 270 tests
  passing with no test edited; if a test needs editing, the re-export is wrong.
- **The duplicated brand could confuse somebody later** → documented in the
  package, and a task greps that no id is branded in two places.
- **A types-only package is unusual** → the package's own README says why, and
  it is the mechanism that makes the no-logic rule true.
- **`nodenext` might reject a `types`-only export map** → probed from both
  workspaces before anything relies on it; if it does, the fallback is adding a
  real `.d.ts` build, which is a contained change to this package only.
- **"Contracts" reads as smart contracts in a Concordium project** → flagged in
  the proposal; cheap to rename now, expensive after two more slices.

## Migration Plan

None in the shipping sense. Rollback is moving two type declarations back and
deleting one lint policy; nothing persists and no behaviour changes.

## Open Questions

- Whether the package should eventually own the payment and delivery result
  types too. It should, when something outside `web` needs them — which is the
  payment change, not this one.
