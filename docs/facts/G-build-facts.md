# G — Build facts: tests, specs, history, stack, guards, method

Analyser G, read-only, nothing spent. Every row carries its source:
`file:line`, the output of a named git/shell command, or `openspec/…`.
Settings are named, never valued. No `.env` was opened.

Test totals are **given, not re-run** — another agent ran `npm run check` and it
PASSED: **3188 tests across 138 test files**, split **20 + 1953 + 939 + 276** on
Node **v26.13.1**.

---

## 1. Tests

### 1.1 Per workspace

`npm test` is `npm run test --workspaces --if-present`
(`package.json:24`), so it walks the workspaces in declaration order:
`packages/*`, `web`, `server`, `agent` (`package.json:6-11`). Five workspaces
exist; **four have a `test` script** (`packages/shared-types` has only
`typecheck`).

| Workspace                          | Tests    | Test files | Source of the file count                                  |
| ---------------------------------- | -------- | ---------- | --------------------------------------------------------- |
| `@voxel-guard/web`                 | 1953     | 85         | `find web/src -name '*.test.ts' -not -name '*.network.*'` |
| `@voxel-guard/server`              | 939      | 40         | same over `server/src`                                    |
| `@voxel-guard/agent`               | 276      | 12         | same over `agent/src`                                     |
| `@voxel-guard/concordium-registry` | 20       | 1          | same over `packages/concordium-registry/src`              |
| `@voxel-guard/shared-types`        | —        | 0          | no `test` script (`packages/shared-types/package.json`)   |
| **Total**                          | **3188** | **138**    | 85+40+12+1 = 138, matching the given figure exactly       |

The mapping is **confirmed**, not inferred: `docs/handoff/status.md:364` states
"**3188** (1953 web, 939 server, 276 agent, 20 registry)". It is independently
consistent with a raw count of literal `it(`/`test(` lines — web 1750, server
773, agent 193, registry 13 (`grep -rhoE "^\s*(it|test)…"`; lower than the real
totals because `it.each` expands and some calls span lines, but the same
ordering and magnitudes).

### 1.2 How `npm run check` is composed

`package.json:25` — **four stages, in this order**:

```
npm run typecheck && npm run lint && npm run format:check && npm run test
```

| Stage          | What runs                                                                  | Source                                                 |
| -------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| `typecheck`    | `tsc --noEmit` in every workspace (`--workspaces --if-present`) — all five | `package.json:20`; each workspace's `typecheck` script |
| `lint`         | `eslint .` at the root, one pass over the whole repo                       | `package.json:21`                                      |
| `format:check` | `prettier --check .`                                                       | `package.json:23`                                      |
| `test`         | `vitest run --dir src` per workspace                                       | `package.json:24`                                      |

Note the brief's "lint, typecheck, unit" undercounts: **`format:check` is a
fourth gate**.

The same command is the pre-commit hook: `.husky/pre-commit` loads nvm,
`nvm use` against `.nvmrc`, prints `pre-commit: node $(node -v)`, then runs
`npm run check`. It **exits 1 if the project's Node cannot be activated**, so a
commit cannot be checked on the wrong Node.

### 1.3 Live checks are excluded, then gated again

| Fact                              | Detail                                                                                                                                                                                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naming convention                 | `*.network.test.ts`                                                                                                                                                                                                                                                                                                                |
| Exclusion lives in the **config** | `server/vitest.config.mjs:14-16`, `agent/vitest.config.mjs`, `packages/concordium-registry/vitest.config.mjs` — `exclude: ['…','**/*.network.test.ts']`                                                                                                                                                                            |
| Why there and not in the script   | quoted from `server/vitest.config.mjs:6-9`: "so adding a second network test cannot accidentally put it into `npm run check` — a new `*.network.test.ts` is excluded by the pattern the moment it is named"                                                                                                                        |
| Run by hand                       | `npm run test:network --workspace @voxel-guard/{server,agent}` → `vitest.network.config.mjs`, `include: ['src/**/*.network.test.ts']`, `testTimeout: 30000`                                                                                                                                                                        |
| `.env` reading in the live config | `parseEnv(readFileSync(new URL('../.env', …)))`, absent-or-unreadable is not an error; the config states "**Nothing here prints, logs or returns a value to a reporter**"                                                                                                                                                          |
| Live files                        | 7: `server/src/{badge-check,chain,anchor,agent-sells,payment}.network.test.ts`, `agent/src/{live-report,agent-card}.network.test.ts`                                                                                                                                                                                               |
| Live cases                        | 36 `it(` across those 7 files                                                                                                                                                                                                                                                                                                      |
| Money / API gates                 | 5 top-level `describe.runIf(…)` blocks: `VG_ALLOW_LIVE_PAYMENT` at `server/src/anchor.network.test.ts:65`, `server/src/payment.network.test.ts:72`, `agent/src/live-report.network.test.ts:163,230`; **`VG_ALLOW_LIVE_SUMMARY`** at `agent/src/live-report.network.test.ts:286` ("a real AI summary, written by Claude Haiku 5.5") |
| The rule                          | `CLAUDE.md:31-33` — live checks run by hand and excluded from `npm run check`; EUDemo-spending ones gated behind `VG_ALLOW_LIVE_PAYMENT`, Anthropic-API ones behind `VG_ALLOW_LIVE_SUMMARY` as well                                                                                                                                |

**Gap found.** `web` has **no `vitest.config.mjs`** and no `test:` block in
`web/vite.config.ts` (checked: `git ls-files | grep vitest` returns only the
server/agent/registry configs). Today this costs nothing — web has **zero**
`*.network.test.ts` files — but a web network test added later would land
straight inside `npm run check`, which is exactly the accident the other three
configs were written to prevent.

**Unconfirmed figure.** `docs/handoff/status.md:364-366` says "11 read-only live
checks run by hand per workspace … and **2 that spend real EUDemo**". I could
not reproduce 11 from any count: 7 live files, 36 live cases, 15 top-level
`describe`s of which 5 are `runIf`-gated (so 10 ungated). The count is
**unconfirmed**; quote "7 live test files, 36 cases, 5 gated blocks" instead.

---

## 2. Spec numbers

| Figure           | Counted  | Method (reproducible)                                                  | Handoff claim                                     | Agree? |
| ---------------- | -------- | ---------------------------------------------------------------------- | ------------------------------------------------- | ------ |
| Capabilities     | **29**   | `ls openspec/specs \| wc -l` — 29 directories, each with one `spec.md` | 29                                                | ✅ yes |
| Requirements     | **394**  | `grep -rc '^### Requirement' openspec/specs/*/spec.md` summed          | 394                                               | ✅ yes |
| Scenarios        | **1091** | `grep -rc '^#### Scenario' openspec/specs/*/spec.md` summed            | not claimed                                       | n/a    |
| Archived changes | **35**   | `ls openspec/changes/archive \| wc -l`                                 | 35                                                | ✅ yes |
| Active changes   | **0**    | `openspec/changes` contains only `archive/`                            | "Nothing is active" (`docs/handoff/status.md:25`) | ✅ yes |

Heading pattern confirmed against a real file: `openspec/specs/age-gate/spec.md`
uses `## Requirements` → `### Requirement: …` → `#### Scenario: …`.

Headline figures agree: `docs/HANDOFF.md:21` ("29 capabilities, 394 reqs, 3188
tests") and `docs/handoff/status.md:327` ("**29 capabilities, 394
requirements**").

### 2.1 Disagreement found — the capability **table** in `status.md` is stale

The headline is right; the table under it is not. `docs/handoff/status.md:330-357`
has only **28 rows** summing to **381**, 13 short of its own headline.

| Defect                                      | Counted from `openspec/specs/` | Table says |
| ------------------------------------------- | ------------------------------ | ---------- |
| `delivery-panel` — **row missing entirely** | 8 requirements                 | absent (0) |
| `agent-card` — understated                  | 17                             | 13         |
| `round-runtime` — understated               | 26                             | 25         |

381 + 8 + 4 + 1 = **394**, so the three defects account for the whole gap and no
fourth exists. The other 26 rows match the grep exactly. `status.md:213` does
record `delivery-panel` as a new capability with "**8 requirements** and 23
scenarios" — the table was simply never given its row.

**For the submission: quote 29 / 394 / 35. Do not quote the table.**

---

## 3. Archived changes, in order

35 directories, all date-prefixed (`ls openspec/changes/archive`). Each holds
`.openspec.yaml` (`schema: spec-driven`, `created: <date>`), `proposal.md`,
`design.md`, `tasks.md`, and a `specs/<capability>/spec.md` delta per capability
touched (sample: `2026-12-07-root-and-favicon`, 7 files, 3 spec deltas).

**First: `2026-11-21-agent-roles`. Last: `2026-12-07-root-and-favicon`.**

| #   | Change                             | #   | Change                           |
| --- | ---------------------------------- | --- | -------------------------------- |
| 1   | 2026-11-21-agent-roles             | 19  | 2026-12-02-unique-order-refs     |
| 2   | 2026-11-21-round-steps-and-events  | 20  | 2026-12-03-log-anchor            |
| 3   | 2026-11-21-service-interfaces      | 21  | 2026-12-04-age-proof-body-limit  |
| 4   | 2026-11-22-round-state-machine     | 22  | 2026-12-04-age-proof-browser     |
| 5   | 2026-11-22-send-away-and-round-end | 23  | 2026-12-04-age-proof-unlock      |
| 6   | 2026-11-23-orders                  | 24  | 2026-12-05-age-anchor-visibility |
| 7   | 2026-11-23-round-runtime           | 25  | 2026-12-05-game-grid             |
| 8   | 2026-11-24-dev-round-page          | 26  | 2026-12-05-game-scene            |
| 9   | 2026-11-25-server-foundation       | 27  | 2026-12-05-game-torii            |
| 10  | 2026-11-26-shared-types-package    | 28  | 2026-12-05-start-pose            |
| 11  | 2026-11-27-verification-findings   | 29  | 2026-12-06-agent-card            |
| 12  | 2026-11-27-verification-server     | 30  | 2026-12-06-agent-card-payment    |
| 13  | 2026-11-27-verification-web-port   | 31  | 2026-12-06-agents                |
| 14  | 2026-11-28-eudemo-payment          | 32  | 2026-12-06-service-window        |
| 15  | 2026-11-28-resolve-pending-payment | 33  | 2026-12-07-age-lock              |
| 16  | 2026-11-30-merchant-agent          | 34  | 2026-12-07-delivery-panel        |
| 17  | 2026-12-01-agent-delivery          | 35  | 2026-12-07-root-and-favicon      |
| 18  | 2026-12-02-hash-chain-log          |     |                                  |

Directory order ≠ archive order for the three of 2026-12-06 and the three of
2026-12-07 (alphabetical within a day). `docs/HANDOFF.md:26-27` and
`docs/handoff/status.md:23` give the real order for 2026-12-07:
`delivery-panel` (33rd) → `age-lock` (34th) → `root-and-favicon` (35th).
The table above is **directory order**, so rows 33–35 are not the archive
sequence — **flagged**.

---

## 4. Git history, and the build-window claim

### 4.1 The history

| Fact                                           | Value                                                                                                             | Command                                                 |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| First commit                                   | `87f3b51`, **2026-11-20 20:25:33 +0100**, "Add .gitignore and empty .env.example"                                 | `git log --reverse --format='%h %ad %s' --date=iso`     |
| Last commit                                    | `f6085f9`, **2026-12-07 22:00:44 +0100**, "phase 2 batch 1: the features, the chain, the architecture, the setup" | `git log -1 …`                                          |
| Total commits                                  | **227**                                                                                                           | `git rev-list --count HEAD`                             |
| Distinct days                                  | **18**                                                                                                            | `git log --format=%ad --date=short \| sort -u \| wc -l` |
| Span                                           | 2026-11-20 → 2026-12-07 inclusive = 18 calendar days, **every one of them has commits** (no gap)                  | `git log --format=%ad --date=short \| sort \| uniq -c`  |
| Authors                                        | **1** — `eth3l <atrnd.work@gmail.com>`, all 227                                                                   | `git log --format='%an <%ae>' \| sort \| uniq -c`       |
| Earliest author date = earliest committer date | both `2026-11-20 20:25:33 +0100` — no back-dating, no rewritten import                                            | `git log --format=%ad` / `%cd`, sorted                  |
| Busiest days                                   | 2026-12-06 (32), 2026-12-07 (29), 2026-12-05 (26), 2026-11-28 (20)                                                | same uniq -c                                            |
| Tracked files                                  | **678**                                                                                                           | `git ls-files \| wc -l`                                 |

Tracked file mix (`git ls-files | grep -ioE '\.[a-z0-9]+$' | sort | uniq -c`):
286 `.ts`, 260 `.md`, 39 `.png`, 35 `.yaml`, 22 `.json`, 9 `.svg`, 6 `.mjs`,
4 `.css`, 2 `.html`, plus `.nvmrc`, `.npmrc`, `.gitignore`, `.prettierignore`,
`.env.example`, 2 `.gitkeep`.

Size, for scale (`git ls-files … | xargs wc -l`): **31,797** lines of
non-test TypeScript, **46,080** lines of `*.test.ts` (≈1.45 test lines per
source line), **49,921** lines of Markdown (`docs/` + `openspec/`), 1,389 of
CSS+HTML. Files: `web/src` 174, `server/src` 82, `agent/src` 33,
`packages/` 20.

### 4.2 The build-window claim — **checked, and it holds**

Claim under test: everything in this repo was built inside the 2026-11-20 →
2026-12-07 window; nothing was imported, vendored or copied in.

| What I checked                                 | How                                                                                  | Found                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does the history start with an import?         | `git show --stat 87f3b51`                                                            | **No.** The first commit is 2 files: `.gitignore` (23 lines) and an **empty** `.env.example`. A from-scratch start, not an initial drop.                                                                                                                                                                                                                                        |
| Any file added before the first commit?        | `git log --diff-filter=A --format=%ad --date=short --name-only`, earliest value      | Impossible by construction, and confirmed: no add date precedes 2026-11-20.                                                                                                                                                                                                                                                                                                     |
| Vendored / third-party / generated directories | `git ls-files \| grep -iE 'vendor\|third.?party\|generated\|dist/\|\.min\.\|copied'` | **Zero matches.** `**/dist/**` is also git-ignored and lint-ignored (`eslint.config.mjs:86`).                                                                                                                                                                                                                                                                                   |
| Large data files                               | `git ls-files -z \| xargs -0 ls -l \| sort -k5 -rn \| head -15`                      | Two largest are an identical pair at 604,498 bytes: `web/src/assets/robot.json` and `docs/visual-spec/data/05-robot.json`. **This project's own data** — its own header reads "Orbit v1, the agent robot, as a voxel list with palette role keys", in Orbit voxel units with the project's own axis convention. Added **2026-12-06** (`c0d505d`, `731d8a5`), inside the window. |
| The 39 PNGs                                    | all under `docs/visual-spec/img/`, 190–340 KB each                                   | the project's own by-hand browser screenshots feeding the visual spec; no stock or third-party imagery.                                                                                                                                                                                                                                                                         |
| The 9 SVGs                                     | `git ls-files '*.svg'`                                                               | 4 service icons × 2 (brief copy + asset copy) + `web/public/favicon.svg`. All generated/authored here — the favicon is **emitted by `web/src/assets/favicon.script.ts`** and byte-checked (§6.3).                                                                                                                                                                               |
| Lockfile                                       | `git log --diff-filter=A -- package-lock.json`                                       | added in the **second** commit (`6b63d1c`, 2026-11-20). `lockfileVersion: 3`, 197,991 bytes. **A lockfile is fine** — it is a record of npm resolutions, not authored code, and `node_modules/` is untracked.                                                                                                                                                                   |
| Anything that looks imported from elsewhere    | `git ls-files .claude`                                                               | `.claude/skills/openspec-*` are **mode 120000 symlinks** (6 of them) into the installed `@fission-ai/openspec` package — references, not vendored copies. Added 2026-11-20 (`8db1609`, "Set up OpenSpec and write the project context"). No `.gitmodules`; no submodules.                                                                                                       |

**Verdict: the claim holds.** Every tracked byte was added between 2026-11-20
20:25 and 2026-12-07 22:00, by one author, with no initial import, no vendored
tree, no submodule, and the only large files being the project's own voxel data
and its own screenshots.

**The limit of the evidence, stated plainly.** Git can prove _when a file entered
this repo_; it cannot prove a file was authored rather than pasted in from
elsewhere. The stronger reading — "every line was written in the window" — is
therefore **unconfirmed by git** and unprovable from the repo alone. Nothing I
checked gives any reason to doubt it: file-level provenance, naming, and the
self-describing headers of the only large assets all point in-window.

---

## 5. Languages and dependencies

**Languages:** TypeScript (286 tracked `.ts`, strict), ESM throughout
(`"type": "module"` in every `package.json`), 6 `.mjs` config files, 4 `.css`,
2 `.html`, GLSL inline in the scene shaders, Markdown + YAML for `openspec/`.
No framework: the browser code is hand-written DOM and three.js, no React/Vue.

**Pinning: every single dependency is pinned exactly.** `grep -nE '"[~^]|[~^][0-9]'`
over the root and all five workspace `package.json` files returns **no matches** —
no `^`, no `~`, no ranges anywhere. The only non-literal specifiers are `"*"`,
used for the three in-repo workspace links (`@voxel-guard/shared-types`,
`@voxel-guard/concordium-registry`). `package-lock.json` is `lockfileVersion: 3`.

| Package                                  | Version   | Where                                                         | Role                                                                       |
| ---------------------------------------- | --------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Node                                     | `26.13.1` | `.nvmrc`; `engines: >=26.13.1 <27.0.0` (`package.json:12-14`) | the runtime, enforced by the pre-commit hook                               |
| `typescript`                             | `6.0.3`   | root devDep                                                   | the language                                                               |
| `typescript-eslint`                      | `8.73.0`  | root devDep                                                   | type-checked lint (`recommendedTypeChecked`)                               |
| `eslint`                                 | `10.15.0` | root devDep                                                   | the layer boundaries (§6)                                                  |
| `@eslint/js`                             | `10.0.1`  | root devDep                                                   | `js.configs.recommended`                                                   |
| `eslint-plugin-boundaries`               | `7.4.4`   | root devDep                                                   | **the layer rule itself**                                                  |
| `eslint-import-resolver-typescript`      | `4.4.5`   | root devDep                                                   | so `boundaries` can resolve `.ts` imports                                  |
| `eslint-config-prettier`                 | `10.1.8`  | root devDep                                                   | last in the config array                                                   |
| `prettier`                               | `3.10.1`  | root devDep                                                   | `format:check`, the third gate                                             |
| `husky`                                  | `9.1.7`   | root devDep                                                   | the pre-commit hook                                                        |
| `globals`                                | `17.14.0` | root devDep                                                   | browser vs node globals per layer                                          |
| `@fission-ai/openspec`                   | `2.1.1`   | root devDep                                                   | the spec-driven workflow CLI                                               |
| `vitest`                                 | `5.1.1`   | web, server, agent, registry devDep                           | every test                                                                 |
| `vite`                                   | `8.3.8`   | web devDep                                                    | dev server + production build                                              |
| `happy-dom`                              | `21.0.4`  | web devDep                                                    | the DOM the browser tests run against                                      |
| `tsx`                                    | `4.23.15` | web, server, agent devDep                                     | `dev` watch, the by-hand scripts                                           |
| `@types/node`                            | `26.6.6`  | server, agent, registry devDep                                | —                                                                          |
| `three`                                  | `0.187.0` | web dep                                                       | the 3D scene — **confined to `scene` + `assets`** (§6)                     |
| `@types/three`                           | `0.187.0` | web devDep                                                    | matched to `three` exactly                                                 |
| `@concordium/web-sdk`                    | `12.1.0`  | **web, server and agent** dep                                 | chain reads, transactions, V1 proofs (`/wasm`, `/nodejs`, `/transactions`) |
| `@concordium/browser-wallet-api-helpers` | `3.3.0`   | web dep only                                                  | `detectConcordiumProvider`                                                 |
| `@grpc/grpc-js`                          | `1.14.7`  | server, agent dep                                             | node transport, TLS always                                                 |
| `@x402/core`                             | `2.32.0`  | server, agent dep                                             | the x402 protocol                                                          |
| `@x402/concordium`                       | `2.32.0`  | server, agent dep                                             | the Concordium `exact` scheme, three role exports                          |
| `@anthropic-ai/sdk`                      | `1.14.0`  | **agent only** dep                                            | the optional AI summary (`claude-haiku-5-5`)                               |
| `@fontsource/inter`                      | `5.3.0`   | web dep                                                       | self-hosted font — no CDN, held by a source test (§6.3)                    |
| `@fontsource/jetbrains-mono`             | `5.3.0`   | web dep                                                       | same                                                                       |

Notable absences, each deliberate and visible in the dependency list: **no MCP
SDK** (the registry client is hand-rolled over `fetch`), **no test framework
beyond vitest**, **no HTTP framework** (`node:http` by hand), **no UI
framework**, **no bundler besides vite**, and the root + `packages/*` declare
**no `@concordium/*` or `@x402/*` dependency at all**.

Cross-check: §9 of `docs/facts/A-concordium-features.md` lists the same
Concordium/x402/Anthropic versions. No disagreement.

---

## 6. Lint layers and the unusual guards

### 6.1 The layer rule

`eslint.config.mjs:103-145`. `eslint-plugin-boundaries` over
`web/src/**/*.ts` + `packages/shared-types/src/**/*.ts`, with
`default: 'disallow'` and `checkAllOrigins: true` — so **anything not named is
denied**, including npm packages, which are then opened up and carved back into
again. Three rules are errors: `boundaries/dependencies`,
`boundaries/no-unknown-dependencies`, `boundaries/no-unknown-files`.

Eight elements (`eslint.config.mjs:122-131`): `game`, `services`, `assets`,
`shared`, `scene`, `ui`, `dev` (= `web/src/<name>`), and `shared-types`
(= `packages/shared-types`).

| Layer          | May import (besides itself)      | Line |
| -------------- | -------------------------------- | ---- |
| `shared`       | nothing                          | 28   |
| `game`         | `shared`, `shared-types`         | 29   |
| `assets`       | `shared`                         | 30   |
| `services`     | `game`, `shared`, `shared-types` | 31   |
| `scene`        | `game`, `assets`, `shared`       | 32   |
| `ui`           | `game`, `assets`, `shared`       | 33   |
| `dev`          | every layer + `shared-types`     | 34   |
| `shared-types` | nothing                          | 35   |

Consequences worth naming:

- **`dev` appears in no layer's allow list.** Nothing in the product can import
  the harness (`eslint.config.mjs:13-18`).
- **Two entry policies, not one.** Files at the top of `web/src` are the
  composition roots — the only place a drawing layer and a server-talking layer
  meet. `web/src/dev-page.ts` is category `dev-entry` and gets all seven layers;
  **every other** top-level file is category `entry` and gets the six without
  `dev`. The patterns are ordered so `dev-page.ts` matches first and
  "the narrower policy is the one a file added later falls into"
  (`:41-62`, `:118-121`).
- **`three` is confined to `scene` and `assets`**, written deny-then-allow so a
  layer added later cannot draw until it is named: allow all externals → disallow
  `three`/`three/*`/`three/**` → re-allow for those two types, with the message
  "Only `scene` and `assets` may import three" (`:64-83`).
- **`shared-types` is an element, not an external.** npm links it into
  `node_modules`, so it resolves to a path _inside_ the project and the external
  policies never see it — naming it as an element means `default: 'disallow'`
  does the denying (`:20-25`).
- **The round page may not reach any service.** `no-restricted-imports` on the
  single file `web/src/dev/round-page.ts` forbids `**/fake-services`,
  `**/services`, `**/services/*`: "The round page talks to the game only through
  RoundRuntime. Build the runtime in round-session.ts." Boundaries cannot express
  this — both files are `dev` (`:147-172`).
- **The agent is a separate party, enforced.** `no-restricted-imports` on
  `agent/src/**/*.ts` forbids `**/web/**`, `**/server/**`, `@voxel-guard/web`,
  `@voxel-guard/server`: "it does not take the counterparty's word for whether it
  was paid, and code it imports from the counterparty is the counterparty's
  word". The comment notes `@concordium/web-sdk` is unaffected because the
  patterns match a path segment that is exactly `web` (`:184-217`).
- Globals are per area: `globals.browser` for `web/src`, `globals.node` for
  `server/src` and `agent/src` (`:106`, `:174-182`).

### 6.2 Source tests — tests that read a module as text

The repo's signature guard. **17 files named `*.source.test.ts`**, plus a further
~22 ordinary tests that also read files as text
(`grep -rln -E "readFileSync|readFile\(|fileURLToPath" … --include='*.test.ts'`
→ 39 files in all: 24 in `web`, 14 in `server`, 1 in `agent`). They assert what a
module _does not contain_, which no behavioural test can.

Every one of them also carries an **anti-vacuity case** — a test that the sweep
found something at all, so an empty match cannot pass. Examples: "reads the
panel's modules, so an empty sweep cannot pass"
(`web/src/ui/delivery-panel.source.test.ts:73`), "finds colours at all, so an
empty sweep cannot pass" (`web/src/ui/age-lock.source.test.ts:68`), "the sweep
itself cannot pass by finding nothing"
(`web/src/services/age-flow.source.test.ts:146`), "exists, so this test is about
something" (`web/src/game-page.source.test.ts:56`).

| File                                           | What it forbids                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/src/game-page.source.test.ts`             | the player's page may name **no** harness, state, verdict, payment row, panel state, age-lock message or outcome field of its own; must load "the composition root and nothing else", bring in no stylesheet, build "the real ports, with no stand-in on the player's path", request no wallet connection on load, and have "no way into the harness" (`:101`)                                                                                                    |
| `web/src/dev-page.source.test.ts`              | the harness page must reach `dev` **only behind the development flag**, render nothing itself, stay "plain: no chrome, no canvas, no colour"; also checks vite's input map names every page and pins dev server and preview to one origin                                                                                                                                                                                                                         |
| `web/src/game/cast.source.test.ts`             | the cast size is **nowhere written out as a number** and the count constant is not restated — it comes from the service's own count                                                                                                                                                                                                                                                                                                                               |
| `web/src/game/services.price.test.ts`          | **the price text-read**: reads `agent/src/price.ts` as text and asserts the catalogue's price is the agent's charge "to the atomic unit", names the same asset, uses the same decimals, and "would notice a changed figure on either side" — two processes' prices cannot drift                                                                                                                                                                                   |
| `web/src/game/cast-identities.test.ts`         | the cast's token identities live in one module, are "named by no other module in the browser", and the closed decision is recorded as decided in `openspec/config.yaml`                                                                                                                                                                                                                                                                                           |
| `web/src/ui/agent-card.source.test.ts`         | **the stylesheet declares no card measurement of its own** and consumes every measurement the module exports; the layer imports no rendering library, reaches no service or scene, names no agent token address, decides no verdict/payment/delivery text, names the explorer host nowhere, and spells no payment text into the CSS                                                                                                                               |
| `web/src/ui/age-lock.source.test.ts`           | **the stylesheet-colour-literal test**: "uses only colours the window, the card or the panel already uses" (`:72`); declares no `--vg-al-*` of its own; has **no `content:` at all**, "so no sentence can hide in it"; names no explorer host; the DOM module reads no answer and spells no message                                                                                                                                                               |
| `web/src/ui/delivery-panel.source.test.ts`     | **introduces no colour the card's or the window's stylesheet does not have** (`:209`; `status.md:262`: "fails on any hex in `delivery-panel.css` absent from the other two"); `innerHTML` only in the two modules that parse their own markup and only into a **detached** template; the renderer creates no element that could carry a target or run anything and sets **no attribute**; builds no blob, no object URL, no download attribute, names no filename |
| `web/src/ui/service-window.source.test.ts`     | no window measurement in the sheet; exactly one width breakpoint "so a second could not disagree"; scanlines take no pointer; reduced motion answered with the module's duration; and **"self-hosts all four font faces and reaches for no CDN"** (`:116`)                                                                                                                                                                                                        |
| `web/src/ui/agent-card-verdict.source.test.ts` | the verdict mapping **reads no role at all**, by property or by index, and names none of the three roles once the prose is gone; the view model never asks what kind an agent is in order to price it                                                                                                                                                                                                                                                             |
| `web/src/scene/game-scene.source.test.ts`      | the renderer, controls, handle and camera: what may cross the handle, nothing more                                                                                                                                                                                                                                                                                                                                                                                |
| `web/src/scene/grid-floor.source.test.ts`      | the shader's contents; "the grid is static"                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `web/src/scene/gate-portal.source.test.ts`     | the portal shader, and the portal's place in the scene                                                                                                                                                                                                                                                                                                                                                                                                            |
| `web/src/scene/torii-gate.source.test.ts`      | the gate in the scene, the hover light's caller, the pointer beside the controls, what crosses the handle                                                                                                                                                                                                                                                                                                                                                         |
| `web/src/scene/agent-robots.source.test.ts`    | the robots as drawn — the look is not decided here                                                                                                                                                                                                                                                                                                                                                                                                                |
| `web/src/services/wallet.source.test.ts`       | **the wallet port holds no key** and never has                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `web/src/services/age-check.source.test.ts`    | the WASM is loaded by dynamic `import()` only when a check starts, so it stays a separate chunk                                                                                                                                                                                                                                                                                                                                                                   |
| `web/src/services/age-flow.source.test.ts`     | the steps, the spend ladder and the shared vocabulary are each **declared in one place**                                                                                                                                                                                                                                                                                                                                                                          |
| `server/src/age-proof.source.test.ts`          | the age check **never calls a library that would sign outside the signing queue** (`:46`) — this is what holds `VerificationRequestV1.createAndAnchor` and `registerAnchor` out; submits through the shared submitter and queue; builds and signs no transaction of its own; holds a node client in exactly one file; that file decides nothing about an outcome; and **passes on no library or node message as a reason** (`:124`)                               |
| `server/src/scripts.test.ts`                   | the by-hand scripts are excluded from the build, imported by nothing that ships, unreachable through any route, absent from a made build; the anchor pre-flight "never reaches a submit", never writes what it reads, and **prints no setting value in any section** (`:134`)                                                                                                                                                                                     |
| `web/src/ui/explorer-link.test.ts`             | the explorer host is **named in this module only, and the test knows which** (`:90`)                                                                                                                                                                                                                                                                                                                                                                              |

### 6.3 Byte-identity and generator tests

| File                                                                         | What it asserts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/src/assets/favicon-icon.test.ts`                                        | **the favicon byte-identity test.** The committed `web/public/favicon.svg` "is what the generator produces now" (`:210`) and "sits where the pages ask for it" (`:216`), and **every page links it at the one address** (`:223-227`). Plus the icon's own geometry read off the real torii: square at the stated side, top beam one run across nearly the whole width, opening open with a pillar each side, pillars on the floor, beam above them; the emitted SVG holds **exactly two colours**, every rect on whole cells inside the frame, **one rect per run and no more**, and "holds nothing a 16 px raster would lose" (`:184`). Generator: `web/src/assets/favicon.script.ts` (`npm run favicon`) |
| `web/src/assets/robot-data.test.ts`                                          | `web/src/assets/robot.json` is **byte-for-byte identical to the brief's own** `docs/visual-spec/data/05-robot.json`, "would notice a single changed byte", and is prettier-exempt **at every path, which is why the bytes can match**                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `web/src/assets/service-icons.test.ts`                                       | each service SVG is a byte-identical copy of the brief's, "would notice a single changed byte", is what the module serves "so the import cannot drift from the file", and has no prettier exemption beyond the needed one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `web/src/assets/torii.test.ts`, `torii-boxes.test.ts`, `agent-model.test.ts` | the same brief-versus-asset discipline for the gate's and the robot's box data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Both `wc -l`-verified copies are 604,498 bytes each — the pair is the repo's
largest tracked content, and the test is what keeps them one file in two places.

---

## 7. How the work was done

### 7.1 OpenSpec, spec-driven

`openspec/config.yaml:1` — `schema: spec-driven`. The CLI is
`@fission-ai/openspec@2.1.1` (root devDep), driven through six symlinked skills
in `.claude/skills/`: **`openspec-propose` → `openspec-apply-change` →
`openspec-archive-change`**, with `openspec-explore`, `openspec-update-change`
and `openspec-sync-specs` alongside. Each archived change carries
`.openspec.yaml` (`schema: spec-driven`, `created:`), `proposal.md`, `design.md`,
`tasks.md`, and one `specs/<capability>/spec.md` delta per capability touched;
archiving folds the deltas into `openspec/specs/`.

`openspec/config.yaml` also holds the project context the skills apply when
proposing — "Constraints and decisions only — things an agent cannot infer by
reading the code" — including the five **core rules that must never be broken**
(no payment without a passed verification in the current round; the player is
always in control and agents never leave on their own; the round ends with a real
delivery; **design for features, not for the demo — no demo-only screens or code
paths**; verification results come from the server, never decided in the
browser), the six round steps, the four roles, and the MVP scope. It is also the
register of open decisions, which `CLAUDE.md:50-51` forbids guessing.

**Specs are written to become tests.** `CLAUDE.md:27-28`: "**Every guard is
probed in the failing direction**, and specs are written as given/when/then so
they become tests." The spec files bear this out — `### Requirement:` followed by
`#### Scenario:` blocks, 394 requirements and 1091 scenarios, ≈2.8 scenarios per
requirement. `CLAUDE.md:22-23` makes `openspec/specs/` authoritative for
requirements and `eslint.config.mjs` for the layer boundaries, and tells an agent
to point at them rather than restate them.

### 7.2 The agent and the working rules

Claude Code, with `CLAUDE.md` as the standing instruction and
`docs/HANDOFF.md` + `docs/handoff/*.md` as the carried state
(`CLAUDE.md:3-5`: read `HANDOFF.md` first, then only the topic files a task
needs — `status.md`, `decisions.md`, `obligations.md`, `concordium.md`,
`next.md`).

| Rule                                                                                                                                                  | `CLAUDE.md` |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Small changes, about 30 minutes each.** Each ends with `npm run check`, commit, push, archive                                                       | `:9-10`     |
| **Stop after each section of `tasks.md`** — report, check, commit, push, wait for the go-ahead                                                        | `:11-12`    |
| A section stop is reported in exactly one form: `Tasks: … · Tests: … · Commit: … · Blocking: …`                                                       | `:13-17`    |
| **Proposals stay at about 20 tasks**; a bigger plan is split before any of it is applied                                                              | `:19-20`    |
| Use the Node in `.nvmrc` (26.13.1) for every command                                                                                                  | `:21`       |
| **Every guard is probed in the failing direction**                                                                                                    | `:27-28`    |
| **A by-hand browser step ends every change** — "a stand-in and the real thing can disagree about what decides an answer, and only a browser finds it" | `:29-30`    |
| Live checks by hand, excluded from `check`, re-gated behind `VG_ALLOW_LIVE_PAYMENT` / `VG_ALLOW_LIVE_SUMMARY`                                         | `:31-33`    |
| Commit or stash before any probe that reverts files; never `git checkout` over uncommitted work — "it has destroyed work once"                        | `:37-38`    |
| A probe stashes, never commits with `--no-verify`                                                                                                     | `:39-42`    |
| **Nothing that skipped the hook is ever pushed**                                                                                                      | `:43-45`    |
| Never print, log or commit secrets; a config refusal names settings, never values; the server holds the keys, the browser never does                  | `:46-47`    |
| Keys are pasted by the user only — never generated, invented, committed, or asked for in a tracked file                                               | `:48-49`    |
| **Never invent UI layout or visuals**, and never guess an open decision                                                                               | `:50-51`    |
| Subagents do all lookups, research, chain/explorer reads and test runs; the main session gets counts, failing names and `file:line` only              | `:52-55`    |

The rules are machine-enforced where they can be: `.husky/pre-commit` runs
`npm run check` on the `.nvmrc` Node and refuses to proceed if it cannot activate
it, which is what makes "each change ends with `npm run check`" a property of the
history rather than an intention.

### 7.3 By-hand browser and testnet checks before each archive

`docs/handoff/status.md` records a section per change in the form
"**`<name>` — built, checked by hand, archived <date>**" (e.g. `:51`, `:94`,
`:204`, `:371`, `:441`, `:499`, `:540`), each noting the test delta, the
capabilities and requirements touched, and whether the change touched the chain —
`status.md:68`: "**Nothing in it anchors, signs, pays or reaches the chain**",
`:106`: "No automated test anchors, signs, pays or reaches the chain". The real
testnet evidence for the by-hand rounds (transaction hashes, anchor bytes,
measured fees, the wallet's own displayed strings) is in
`docs/handoff/concordium.md`, summarised in `docs/facts/A-concordium-features.md`
§2, §4, §5 — 8 settled EUDemo transfers and 9+ measured `register-data` anchors.

---

## 8. Headline numbers, safe to quote

| Number                  | What                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| **3188**                | tests passing, across **138** test files, on Node **26.13.1**                                       |
| 1953 / 939 / 276 / 20   | web / server / agent / registry                                                                     |
| **4**                   | gates in `npm run check`: typecheck, lint, format:check, test                                       |
| **7**                   | live testnet test files (36 cases), excluded from `check`; 5 blocks re-gated behind a named setting |
| **29**                  | capabilities in `openspec/specs/`                                                                   |
| **394**                 | requirements, **1091** scenarios                                                                    |
| **35**                  | archived OpenSpec changes, 0 active                                                                 |
| **227**                 | commits, **18** consecutive days, one author                                                        |
| 2026-11-20 → 2026-12-07 | the whole build window, start to last commit                                                        |
| **678**                 | tracked files; 31,797 lines of source TS, 46,080 of test TS                                         |
| **8**                   | lint-enforced layers in `web/src`, `default: 'disallow'`                                            |
| **17**                  | `*.source.test.ts` guards (39 tests read a file as text in all)                                     |
