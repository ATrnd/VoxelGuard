# Design

## Context

See `proposal.md` — Why. `docs/visual-spec/03b-service-window.md` is the authority for every value;
this document records only what the brief leaves to the implementation, and what the codebase forces.

What the codebase already gives us:

- **The gate reports its click.** `onGateClicked?: () => void` (`web/src/scene/game-scene.ts:97`)
  fires from `createGatePointer` (`game-scene.ts:371-373`); today the page logs a line
  (`web/src/game-page.ts:48-50`). The gate's state is a plain union
  `GateState = 'free' | 'round-running'` (`web/src/scene/gate-maths.ts:46`), set through
  `GameScene.setGateState` (`game-scene.ts:447-456`), which re-decides the hover without the pointer
  moving via `pointer.refresh()`. The hover light is gated purely by
  `hoverLightTarget(hovered, state)` (`gate-maths.ts:383`) and the cursor is written in exactly one
  place (`web/src/scene/gate-pointer.ts:141`).
- **Layers.** `ui` may import `ui`, `game`, `assets`, `shared` (`eslint.config.mjs:32`) — not
  `scene`, and not `@voxel-guard/shared-types`. Only a top-level `web/src/*.ts` entry may see every
  player layer (`eslint.config.mjs:118-121`), so `game-page.ts` is the one place `ui` and `scene`
  meet.
- **The DOM-free numbers pattern** to copy: `grid-maths.ts` and `gate-maths.ts` export frozen
  top-level constants that their tests read directly and derive the rest from one source.
- **There is no CSS in the repo at all.** The only styling is the inline `<style>` in
  `web/game.html:19-31`, and `web/src/game-page.source.test.ts:50-56` asserts that file contains
  neither `rel="stylesheet"` nor `.css`.
- **Tooling needs no change.** Externals are allowed by default and only `three` is carved out
  (`eslint.config.mjs:63,73-81`), so a font package imports cleanly from `ui`.
  `web/tsconfig.json:5` already types `vite/client`, which declares `*.css`, so a side-effect CSS
  import type-checks today. ESLint's `boundaries/include` is `*.ts` only
  (`eslint.config.mjs:111`), so a `.css` import target is ignored rather than unknown — the same
  reason `web/src/assets/torii.ts:24` may import a `.json`.

## Goals / Non-Goals

**Goals:**

- The window is plain TypeScript and CSS in `ui`, with no three.js and no framework.
- Every number the brief states appears exactly once, in a DOM-free module, and reaches the CSS from
  there (brief decision 13).
- Price and agent count come from data, not from the window (brief decision 3).
- The gate stops being hoverable while the window is open without the portal turning amber
  (brief decisions 10 and 14).

**Non-Goals:**

- The round flow a chosen service starts, the caption bar, the activity log, the avatar, the
  notices, and the age-proof flow on the locked card. The two events are logged and nothing else
  (brief decision 10).
- Re-shooting the brief's screenshots. They were taken at the prototype's pose with its avatar and
  side panels; the by-hand check compares the window, not what is behind it.

## Decisions

### 1. Three modules, one per layer, meeting only at the entry

`web/src/ui/service-window-maths.ts` holds the numbers and the pure text formatting and touches no
DOM. `web/src/ui/service-window.ts` builds the DOM and owns the focus trap. `web/src/game/services.ts`
holds the catalogue. `web/src/game-page.ts` wires the gate to the window and the window's two events
to its log lines, and is the only file that imports both `scene` and `ui`.

The catalogue cannot live in `ui`: the price is a `Price`-shaped value and `ui` may not import
`@voxel-guard/shared-types`, while `game` already does (`eslint.config.mjs:28,32`). It also cannot
live in `scene`. _Alternative rejected:_ widening `ui`'s allow-list to reach `shared-types` — the
boundary is the thing keeping the window ignorant of the chain, and a catalogue is game data by
nature, not presentation.

### 2. A third gate state, not a second flag

`GateState` gains `'service-window-open'`. The window-open gate is then *busy* everywhere busy
already means something: `hoverLightTarget` returns 0, `gate-pointer`'s `decide()` leaves the cursor
alone, and `setGateState` already calls `pointer.refresh()` so a pointer resting on the gate when the
window opens loses its light without moving — which is the only case the backdrop does not solve by
itself, since it covers the canvas and takes every later pointer event.

That makes `game-scene`'s existing "Portal colour per state" requirement wrong rather than merely
incomplete: it reads "#3ee07a while the gate is free and #f5b041 while a round is running", which
leaves a third state's portal unstated, and the brief requires green. The delta re-words it so amber
is tied to the round and green is the default, and generalises "the gate becoming busy" in
"Gate hover". Both are MODIFIED with every existing scenario kept byte-identical and one scenario
added each — `game-scene` keeps **18** requirements.

_Alternatives rejected:_ a separate `setHoverSuspended(boolean)`, which would add a second
state-like input that must agree with the first; and calling `setGateState('round-running')` while
the window is open, which turns the portal amber and so breaks brief decision 10 outright.

**Carry forward from `game-torii`:** OpenSpec refuses a MODIFIED block that drops a scenario, and
*renaming* a scenario reads as dropping it. Both modified blocks keep their scenario headings
byte-for-byte; only descriptions change and new scenarios are appended.

### 3. Numbers reach the CSS as custom properties, set from the module

`service-window-maths.ts` exports the numbers and a frozen map from CSS custom-property name to
value string. On open, the window writes that map onto the backdrop element with
`style.setProperty`, and the stylesheet consumes `var(--vg-sw-*)` with no literal of its own. A
source test reads `service-window.css` as text and fails if any of the brief's numbers appears in it
as a literal, which is what brief decision 13 asks for in its last line.

Nothing in `web/src` writes a CSS custom property today — this is the first. _Alternative
rejected:_ generating the stylesheet at build time, which would put a number in two files and need a
build step nothing else here has.

Only the numbers that the brief's test list names are variables: width 860, bottom 140, edge 16,
dim 0.6, entrance 220 ms, scale 0.96, breakpoint 760, card transition 140 ms. The colours, radii and
shadows stay in the CSS, where they are read against the screenshots rather than against a test —
the brief's constant list is what defines the set, and widening it would mean asserting colours no
test can judge (`game-torii` proved a colour only in a browser, after a Display-P3 conversion).

The 760 px breakpoint is the one number that cannot be a custom property: `@media` queries cannot
read `var()`. It is declared once in the module, consumed by the tests, and the source test asserts
the media query's literal matches the module's value rather than forbidding it.

### 4. The icons are copied, with a byte-for-byte guard

The four SVGs are copied into `web/src/assets/` and a test asserts each copy is byte-identical to
`docs/visual-spec/data/`, exactly as `web/src/assets/torii-boxes.test.ts` does for the gate's box
data (`node:fs/promises`, the repo root from `import.meta.url`, `Buffer.equals`). The game may not
import from `docs/`, so a copy is the only way, and a guard is what keeps the copy honest.

Unlike the JSON pair, these need **no** `.prettierignore` entry: prettier has no SVG parser, so
`prettier --check .` does not touch them. The brief's Values section refers to a combined
`03b-icons.svg`, which **does not exist** — four separate files were delivered and are named in the
brief's own file list. The four are the authority; the combined-sprite phrasing is stale.

All four share `viewBox="0 0 24 24"` and carry `fill="none" stroke="currentColor" stroke-width="1.6"
stroke-linecap="round" stroke-linejoin="round"` **on the root `<svg>`, not on the paths**. The paths
alone render nothing, so the icon module inlines each file's root attributes with it.

### 5. Fonts: `@fontsource`, pinned exact

`@fontsource/jetbrains-mono` (400, 700) and `@fontsource/inter` (400, 600) — the official
open-licence releases repackaged for self-hosting, imported as side-effect CSS from the stylesheet's
own module so Vite fingerprints and bundles the woff2 files. No CDN (brief decision 11), and no
`public/` directory, which Vite would copy unhashed.

Every dependency in `web/package.json` is a bare exact version, so these are written exact too. The
four static weights are the non-variable packages; `@fontsource-variable/*` would ship axes nothing
asks for.

**Named before adding, as asked:** two packages, `@fontsource/jetbrains-mono` and
`@fontsource/inter`; four CSS entry points, `.../400.css` and `.../700.css` from the first,
`.../400.css` and `.../600.css` from the second. No font file is committed to the repo and no other
file is added for them.

### 6. The focus trap enforces the brief's order explicitly

Tab order is Market data report → Product order → Age-restricted shop → Travel booking → close →
back to the first card. The close button sits **earlier** in the DOM (it is in the header), so the
browser's own order would reach it first. The trap therefore keeps an explicit ordered list of the
five elements and, on Tab or Shift+Tab, moves focus to the next or previous entry and prevents the
default. Coming-soon cards stay in the ring: they are `aria-disabled="true"`, not `disabled`, so
they remain focusable and can answer "Not available yet."

### 7. A full click outside, tracked as a pair

The backdrop closes only when both press and release land outside the window (brief decision 7). The
window records the press target and compares it on release, so a drag that starts outside and ends
inside — or the reverse — leaves it open. This is the same press/release reasoning
`gate-maths.ts:412` already applies to telling a click from a drag.

### 8. The price formatter is web-local, and differs from the agent's on purpose

The real price is **0.25 EUDemo = `250000` atomic units at 6 decimals**
(`agent/src/price.ts:35-38`, the stated source of truth; the server's copy at
`server/src/price.ts:122`). The browser can import neither — `agent` and `server` are not web
dependencies, and `@voxel-guard/shared-types` ships no JavaScript, only the `Price` type
(`packages/shared-types/src/price.ts:19-22`). So the catalogue carries the figure, a third copy, for
the reason `web/src/dev/round-session.ts:238-244` already records: the server refuses a mismatch
loudly rather than paying the wrong amount quietly.

The agent's `wholeTokens` (`agent/src/report.ts:102-108`) strips **all** trailing zeros, so
`1000000` → `'1'`. The brief requires no fewer than two decimal places, so `1000000` → `'1.00'`.
The two formatters disagree by specification, not by accident; both render `250000` as `0.25`.

## Risks / Trade-offs

- **The agent count has no source in the repo** → derived as **1** from the brief's own decision 2,
  "the one real service, sold by agent 1309", and from decision 3 supplying the singular form "1
  agent available" as something the window must be able to produce. It lives in the catalogue as a
  single value, so correcting it is a one-line change in data, with the plural path already covered
  by tests. Flagged for confirmation before apply.
- **A third copy of the price** → the two existing copies already disagree with nothing, and a
  mismatch surfaces as a refused payment rather than a wrong charge. The alternative — making
  `shared-types` ship JavaScript — is a much larger change than this window.
- **First CSS in the repo** → `prettier --check .` formats CSS, so the file is prettier-clean from
  the start; `eslint .` does not lint CSS at all, so the source test is the only guard on it, which
  is why decision 3's literal check matters.
- **`backdrop-filter: blur(2px)`** → unsupported browsers lose the blur and keep the dim, which
  changes nothing the window depends on. Not animated, per the brief.
- **Reduced motion** → every animation runs in 1 ms under `prefers-reduced-motion: reduce`, so the
  entrance cannot be the reason the window appears not to open.
- **Screenshot comparison is approximate** → the brief's images carry the prototype's avatar, side
  panels and pose. The by-hand step compares the window only, and says so.

## Open Questions

None that change the specs, the approach or the tasks. The agent count is an assumption rather than
an open question — it is recorded above, its value sits in one place, and both number forms are
tested either way.
