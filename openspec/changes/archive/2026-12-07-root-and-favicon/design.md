# Design

## Context

See `proposal.md` — Why. What shapes the approach is the existing shape of the
web entry points and the lint boundary over them.

There is no router. Vite serves two documents named as inputs in
`web/vite.config.ts:13-16`, and which page you get is decided by the address you
type. `web/index.html` loads `web/src/main.ts`, which renders a placeholder and,
in development only, dynamically imports `web/src/dev/index.ts`; that module is
the one place a query string is read, through the pure
`shouldMountRoundPage(search)` in `web/src/dev/round-page.ts:74`. The game's
document is `web/game.html`, with the repo's only inline `<style>` and
`web/src/game-page.ts` as its composition root.

The boundary that constrains the move is `eslint.config.mjs:115-118`:
`web/src/main.ts` is matched first and lands in `dev-entry`, which may import
every layer; every other `web/src/*.ts` falls through to `entry`, which may not
import `dev`. That is deliberate — it is what makes `game-scene`'s "the game
page cannot reach the harness" scenario true by lint rather than by care.

## Goals / Non-Goals

**Goals:**

- One address each, decided by the build's input map rather than by code at
  runtime: the root URL is the game, the harness has a page of its own.
- The harness keeps a document with nothing else on it, so `dev-round-page`'s
  "its own area, nothing replaced or decorated" stays literally true.
- The lint boundary keeps refusing the game page's root access to `dev`; only
  the harness's own entry gains it.
- The favicon's shape comes from the gate the scene already draws, so no visual
  is invented.

**Non-Goals:**

- No router, and no runtime branch that picks a page. The marker still only
  gates whether the harness mounts on its own page; it never selects between
  pages.
- No change to the game page's look, the scene, or any round behaviour.
- No change to `WEB_ORIGIN`, the port, or anything in `server/`.
- Not lifting the game page's wiring out so a test can construct it — that stays
  deferred (`docs/handoff/next.md:325`).

## Decisions

**1. Swap the documents, rather than branch inside one.**
`web/index.html` takes over `game.html`'s content — the inline `<style>`, the
full-window host element, the `#14171f` background — and loads
`web/src/game-page.ts`. `game.html` is deleted and its name removed from the
input map. The harness gets a new `web/dev.html`, plain, with no style and no
chrome, loading a new `web/src/dev-page.ts` whose whole job is what `main.ts`
does today: in development, mount the harness if the marker is in the address.
`web/src/main.ts` is deleted along with the placeholder it renders.

*Alternative considered and rejected:* keep one root document and have its entry
import either `./game-page` or `./dev/index` depending on the marker. It would
make the address literally `/?dev-round`, but the game's chrome would then have
to be applied at runtime instead of sitting in the document, and whichever way
the chrome is applied the harness either inherits it or the game page stops
being plain HTML. The user chose the two-document form; it also keeps
`dev-round-page`'s "undecorated" requirement checkable by reading a file.

**2. Name the new entry in the lint boundary, do not widen the existing rule.**
`eslint.config.mjs` gains `web/src/dev-page.ts` to the `dev-entry` pattern list,
ahead of the `web/src/*.ts` fall-through. The `entry` policy is left alone, so
`game-page.ts` still cannot import `dev` and the `game-scene` scenario still
holds. Widening `entry` to reach `dev`, or moving the harness host under
`web/src/dev/`, were both rejected: the first removes the guard, and the second
would make the Vite input point inside a directory the production build is meant
to exclude entirely.

**3. The marker stays exactly as it is.**
`shouldMountRoundPage` and `MARKER = 'dev-round'` move address but not
behaviour, and `web/src/dev/round-page.test.ts:169` keeps passing untouched. The
harness page without the marker is an empty document, which is what makes the
new third scenario on `dev-round-page` — the marker on the root URL does nothing
— true for free: the root document has no code that reads a query string.

**4. The favicon is generated from `torii-boxes.json`, then committed as a file.**
`web/src/assets/torii-boxes.json` is a flat box list in voxels with y up and the
origin at the gate's centre on the floor — the same data the scene builds the
gate from. A small script projects the front elevation of that list onto a
16-unit square grid and emits `web/public/favicon.svg`: one `#14171f` background
rect, then one rect per voxel column of the gate in `#3ee07a`, snapped to whole
units so nothing is thinner than a pixel at 16 px. The SVG is committed; the
script is kept so the icon can be regenerated if the gate changes, and a test
asserts the committed file still matches what the script produces.

*Alternative considered and rejected:* drawing the SVG by hand. It is 20 lines
either way, but a hand-drawn gate is a new visual, which CLAUDE.md forbids, and
it would silently drift from the gate on screen.

**5. `web/public/` for the icon, not an inlined data URI.**
Vite's default `publicDir` is `web/public`, which does not exist yet; creating it
serves `/favicon.svg` at a stable address from both documents with no config
change. A data URI in each `<link>` was rejected because it duplicates the icon
in two documents and cannot be diffed. The PNG stays out until something asks
for it; the spec only allows one if the build or a browser cannot use the SVG,
and nothing has.

**6. The root-URL mapping is checked by hand, not by a test.**
Nothing in the suite constructs a Vite server or a URL map, and
`web/src/game-page.ts` cannot be instantiated at all — it builds a real
`WebGLRenderer`, which is why `web/src/game-page.source.test.ts` reads it as
text. Tests can therefore assert the input map, which document loads which
entry, the `<link rel="icon">` in both heads, and the committed SVG's contents;
the sentence "the root URL opens the game" is only true in a browser. Both of
`agent-card`'s by-hand bugs lived in exactly that gap, so the change ends with a
browser step and the specs' root-URL scenarios are verified there.

## Risks / Trade-offs

- **`web/src/game-page.source.test.ts` asserts the inverse of the new layout** —
  `:472`–`:490` require the root document to hold `/src/main.ts`, no `<style`,
  no `#14171f` and no `game-page`. → Those four assertions are rewritten in the
  same task that swaps the documents, and the `game.html` block's assertions
  move onto `index.html` rather than being dropped, so the guards survive the
  move instead of thinning. The probe is to break each one and confirm exactly
  the expected test fails.
- **The harness's address changes, and the handoff docs name the old one** →
  `docs/handoff/next.md`, `docs/handoff/status.md`, `README.md:91` and
  `web/src/dev/README.md:12,20` all quote `?dev-round` on the root; every
  occurrence is updated in the same change, and the by-hand step opens the new
  address from a cold browser rather than a bookmark.
- **A stale `web/dist` from a previous build still has `game.html`** → the
  by-hand step is run against a fresh `npm run dev`, and `web/dist` is
  gitignored, so nothing stale is committed. Worth a line in the browser step.
- **The production build must still exclude the harness** — `dev.html` is a
  named input, so it is built even though it is useless in production, and
  `dev-round-page`'s "no part of it appears in a production build" scenario must
  keep passing. → The harness is still reached only by a dev-only dynamic
  import inside `dev-page.ts`, so the built `dev.html` holds no harness code;
  the existing production-build scenario is probed to confirm that, and if a
  named input turns out to drag it in, `dev.html` is dropped from the input map
  for production builds instead.
- **A 16 px icon derived from a voxel list can still read as mush** → the
  spec's scenario is the acceptance test and it is checked in a browser tab at
  the real size, not only in a unit test; the fallback is to thicken to whole
  voxel columns, which the grid snapping already does.

## Migration Plan

Nothing persists and nothing is deployed, so there is no migration beyond the
addresses. Anyone with `/game.html` or `/?dev-round` open reloads to `/` and
`/dev.html?dev-round`. Rollback is a revert of the change: the input map, the
two documents and `eslint.config.mjs` move together in one commit per section,
and no data or on-chain state is touched.

## Open Questions

- Whether any browser in the video run refuses the SVG icon and wants a PNG.
  Deferrable: the spec already says a raster form is added only if something
  cannot use the SVG, so the answer changes one optional task and no
  requirement.
