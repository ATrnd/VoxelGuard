# Proposal

## Why

The root URL opens a placeholder. The game page — the thing the video is about — lives at a second
address, `/game.html`, and the harness sits on the root page behind `?dev-round`. Anyone who opens
the repo's web server sees the wrong thing first, and the video run would have to type a filename on
camera. The two pages should swap: the game at `/`, the harness on a page of its own.

The favicon is the other half of the same gap. Both pages ask the browser for `/favicon.ico` and get
a 404, and nothing in the visual spec says what the icon is, so it has stayed a decision rather than
a task (`docs/handoff/obligations.md:862`, `docs/HANDOFF.md:150`). This change supplies that
decision and closes it.

## What Changes

- `/` opens the game page. `web/index.html` becomes the game's document — it keeps the chrome that
  is in `web/game.html` today, the full-window host and the `#14171f` background — and loads
  `web/src/game-page.ts`. `game.html` stops being a Vite input.
- The harness moves to a page of its own, `web/dev.html` with a new `web/src/dev-page.ts` entry, so
  it still mounts into a plain, undecorated document. The marker is still what opens it: without
  `?dev-round` the page stays empty. **BREAKING** for anyone with the old addresses bookmarked —
  the game moves from `/game.html` to `/`, and the harness from `/?dev-round` to
  `/dev.html?dev-round`.
- `eslint.config.mjs` names `web/src/dev-page.ts` as a `dev-entry` alongside `main.ts`, because a
  top-level file otherwise falls through to `entry`, which may not import `dev`. The game page's
  root stays an `entry` and still cannot reach the harness.
- A favicon: a small voxel torii gate, the grid green `#3ee07a` on the scene background `#14171f`,
  as an SVG that reads at 16 px, served from a new `web/public/`. A PNG is added only if the build
  turns out to need one. Both pages link it.
- The favicon's shape is derived from the gate the game already draws, `web/src/assets/torii-boxes.json`,
  not drawn freehand — the brief is `docs/visual-spec/03-torii-gate.md`.
- `docs/handoff/next.md` loses both owed items; `docs/handoff/decisions.md` gains the favicon
  decision and `openspec/config.yaml` records it as decided.

## Capabilities

### New Capabilities

- `page-chrome`: what the browser is told about a page outside its content — the icon it shows for
  the tab, and the static assets the web build serves to say it. It is shared by both documents and
  belongs to neither the 3D scene nor the harness.

### Modified Capabilities

- `game-scene`: `Requirement: A page of its own` says the game page is separate from the harness and
  its scenario leaves the harness page untouched. It gains the address — the game page is what the
  root URL opens — and its harness scenario names the harness's new page.
- `dev-round-page`: `Requirement: The harness opens only when it is asked for` says that without the
  marker "the development page `/` SHALL look exactly as it did before". The page is no longer `/`,
  and there is no longer an app behind the harness to leave undecorated, so the requirement is
  restated for the harness's own document: the marker is still required, and without it the page
  stays empty.

## Impact

- `web/index.html`, `web/game.html` (retired), new `web/dev.html`, new `web/src/dev-page.ts`,
  `web/src/main.ts` (retired or reduced), `web/vite.config.ts` input map.
- New `web/public/favicon.svg`, and a `favicon.png` only if the build needs it.
- `eslint.config.mjs` — the `boundaries/files` entry for `dev-entry`.
- `web/src/game-page.source.test.ts` — the `index.html` guards at `:472`–`:490` currently assert the
  root page holds no chrome, no `#14171f` and no `game-page`; all three invert. The `game.html`
  guards move with the file.
- Nothing in `server/` — the API serves no static files, so the favicon needs no MIME change there.
- Nothing spends, signs, anchors or reaches the chain.
- `WEB_ORIGIN` keeps its value: the origin is unchanged, only the paths behind it.
