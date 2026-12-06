# Proposal

## Why

A player who clicks the torii gate gets a console line and nothing else: `game-torii`
deliberately opened no interface, because none was specified. `docs/visual-spec/03b-service-window.md`
was approved on 2026-12-06 and specifies one — the modal that lists the services and lets the
player ask for the one the game actually sells. It is the first player-facing interface in the
repo and the only thing standing between a clicked gate and a round.

## What Changes

- A new `service-window` capability: the backdrop, the window, its header and close button, four
  service cards with their states, the three ways to close, the keyboard and focus behaviour, and
  the two events that leave it.
- **Only the Market data report is available.** Product order, Age-restricted shop and Travel
  booking show as coming soon (brief decision 2) — nothing exists behind them, so an available
  tile would be a dead end.
- **The window's numbers live in one DOM-free module** that the tests read and the stylesheet
  receives as CSS custom properties (brief decision 13), so the CSS cannot drift from what the
  tests check. This is the first stylesheet in the repo and the first module to push numbers into
  CSS.
- **A browser-side service catalogue** supplies the price and the agent count; the window formats
  whatever it says and types no figure of its own (brief decision 3). No such data exists today —
  see Impact.
- **The gate's state gains a third value** so that while the window is open the gate counts as not
  free for hover — light and pointer cursor off — without the portal turning amber (brief
  decisions 10 and 14).
- **Two font packages are added and self-hosted**, no CDN (brief decision 11).
- The two events cross as plain values and the page only logs them (brief decision 10). The round
  flow a chosen service starts, the caption bar, the activity log, the avatar and the age-proof
  flow on the locked card are all out of scope.

Not breaking: the game page gains behaviour where it previously logged a line, and no existing
requirement loses a scenario.

## Capabilities

### New Capabilities

- `service-window`: the modal the gate opens — what opens it, what it shows, how it closes, how it
  is driven from the keyboard, and the two events it reports. Owns the service list's presentation
  and formatting, not the round that follows a choice.

### Modified Capabilities

- `game-scene`: the gate's state vocabulary and the portal's colour. The gate needs a state that is
  not free — so hover and the pointer cursor stay off while the window is open, and a resting
  pointer does not keep the light on — while the portal stays green, because an amber portal means
  a round is running and belongs to the round-flow change. The hover and click requirements already
  say "busy"; what changes is that "not free" stops implying "amber".

## Impact

- **`web/src/ui/`** — new: the window, its DOM-free numbers module, its stylesheet. The `ui` layer
  may import `ui`, `game`, `assets` and `shared` (`eslint.config.mjs:32`) and not `scene`, so the
  window never touches three.js; the entry wires the two together.
- **`web/src/game/`** — new: the service catalogue. It has to live here rather than in `ui` because
  `ui` may not import `@voxel-guard/shared-types` and `game` already does.
- **`web/src/assets/`** — the four icons from `docs/visual-spec/data/`, copied with a byte-for-byte
  guard, as `game-torii` did for the gate's box data.
- **`web/src/scene/`** — the third gate state in `gate-maths.ts`, `game-scene.ts` and
  `gate-pointer.ts`.
- **`web/src/game-page.ts:48-50`** — the `onGateClicked` handler stops logging and opens the window;
  the window's two events become the lines it logs instead.
- **`web/game.html`** — unchanged. `web/src/game-page.source.test.ts:50-56` asserts it contains
  neither `rel="stylesheet"` nor `.css`, so the stylesheet is imported from TypeScript and Vite
  bundles it.
- **Dependencies** — `@fontsource/jetbrains-mono` and `@fontsource/inter`, pinned exactly like
  every other dependency in `web/package.json`. No `eslint.config.mjs` change is needed: externals
  are allowed by default and only `three` is carved out (`eslint.config.mjs:63,73-81`). No
  `tsconfig` change is needed either: `web/tsconfig.json:5` already types `vite/client`, which
  declares `*.css`.
- **Price** — the Market data report really costs **0.25 EUDemo = `250000` atomic units at 6
  decimals** (`agent/src/price.ts:35-38`, the stated source of truth; the server's copy at
  `server/src/price.ts:122`). The browser cannot import either, so the catalogue is a third copy,
  for the reason `web/src/dev/round-session.ts:238-244` already records.
- **The agent count had no source anywhere in the repo, and is now decided: 3.** A round sends out
  the legit agent, a villain and a stranger, and telling them apart is the game. The round-flow
  change inherits the obligation to keep the cast it sends equal to this figure (`design.md`,
  decision 9).
- **Spends nothing.** No chain call, no payment, no API key, no network.
