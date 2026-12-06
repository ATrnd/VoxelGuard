# Tasks

Twenty-one tracked tasks over seven sections. Nothing here spends EUDemo, calls the chain or needs an
API key. Applied straight through on the go-ahead of 2026-12-06, stopping only on a blocker and
before section 7.3's by-hand round, which is taken one step at a time.

## 1. Dependencies and the icon copies

- [x] 1.1 Add `@fontsource/jetbrains-mono` and `@fontsource/inter` to `web/package.json` as exact
      pins, matching the file's existing style, and verify `npm run check` still passes and
      `node_modules/@fontsource/inter/400.css` and the three other entry points resolve.
- [x] 1.2 Copy the four icons from `docs/visual-spec/data/` into `web/src/assets/` and add a
      byte-for-byte test modelled on `web/src/assets/torii-boxes.test.ts`; verify each copy equals
      its source by `Buffer.equals` and that the test fails on a deliberately altered scratch copy.
      No `.prettierignore` entry is needed — prettier has no SVG parser (design decision 4).
- [x] 1.3 Add an icon module in `web/src/assets/` exposing the four drawings as inline SVG markup
      carrying the root `fill`, `stroke`, `stroke-width`, `stroke-linecap` and `stroke-linejoin`
      attributes the source files hold; verify a test asserts `viewBox="0 0 24 24"`, stroke width
      1.6 and the path count of each file, since the paths alone render nothing.

## 2. The window's numbers, DOM-free

- [x] 2.1 Create `web/src/ui/service-window-maths.ts` with the brief's constants — width 860, the
      92 % cap, edges 16 and 140, dim 0.6, entrance 220 ms and its curve, scale 0.96, breakpoint
      760, card transition 140 ms — frozen and derived from one source where one derives from
      another, plus the frozen CSS custom-property map of design decision 3; verify a test reads
      every constant against the brief's figure and asserts each appears in the map exactly once.
- [x] 2.2 Add the price and agent-count formatters to that module: atomic units at 6 decimals with
      trailing zeros trimmed to no fewer than two decimals, and the singular and plural count
      labels; verify tests cover `250000` → `from 0.25 EUDemo`, `1000000` → `1.00`, a count of 1 →
      `1 agent available` and a count of 3 → `3 agents available`.

## 3. The service catalogue

- [x] 3.1 Create `web/src/game/services.ts` with the four services in the brief's order — ids,
      names, descriptions, delivery notes and availability, with only the Market data report
      available; verify a test asserts the order, that exactly one is available, and that each
      coming-soon service carries the brief's note.
- [x] 3.2 Give the Market data report its price of `250000` atomic units of EUDemo at 6 decimals and
      its available-agent count of **3** — the legit agent, a villain and a stranger — with a
      comment naming `agent/src/price.ts:35-38` as the price's source of truth and `design.md`
      decision 9 for the count and the obligation it puts on the round flow; verify a test pins both
      figures so a silent edit fails.
- [x] 3.3 Add the price-parity test of `design.md` decision 10: read `agent/src/price.ts` as text
      with `node:fs/promises`, extract `MARKET_DATA_REPORT_PRICE`'s amount and `EUDEMO_DECIMALS`,
      and verify the test asserts both equal the catalogue's, fails when the catalogue figure is
      altered, and fails loudly rather than vacuously if the extraction pattern stops matching.

## 4. The gate's third state

- [x] 4.1 Add `'service-window-open'` to `GateState` in `web/src/scene/gate-maths.ts` and make
      `hoverLightTarget` return 0 for it; verify `gate-maths.test.ts` asserts the light is asked for
      2500 only while hovered **and** free, probing the new state in the failing direction.
- [x] 4.2 Keep the portal green in the new state in `web/src/scene/gate-portal.ts` so only a running
      round turns it amber; verify a test asserts #3ee07a for both `free` and `service-window-open`
      and #f5b041 only for `round-running`.
- [x] 4.3 Make `web/src/scene/gate-pointer.ts` treat the new state as busy for the cursor and for
      clicks, and confirm `setGateState`'s existing `pointer.refresh()` covers a resting pointer;
      verify a `gate-pointer.test.ts` case where the state changes under a stationary pointer and
      both the cursor and the hover request drop, and where a click in that state reports nothing.

## 5. The window's DOM and its look

- [x] 5.1 Create `web/src/ui/service-window.ts` building the backdrop, window, header, close button
      and the four cards with the brief's roles, structure and accessible names; verify a happy-dom
      test asserts `role="dialog"`, `aria-modal="true"`, the title and subline as label and
      description, `tabindex="-1"` on the window, `aria-disabled="true"` on exactly the three
      coming-soon cards, and both accessible-name sentence forms word for word.
- [x] 5.2 Create `web/src/ui/service-window.css`, consuming only `var(--vg-sw-*)` for the numbers of
      task 2.1, importing the four font entry points, and running every animation in 1 ms under
      `prefers-reduced-motion: reduce`; verify `npm run format:check` passes on it and
      `npm run build --workspace web` emits the stylesheet and the woff2 files.
- [x] 5.3 Add a source test over `service-window.css` that fails if any constant from task 2.1
      appears as a literal, and that asserts the `@media` query's breakpoint matches the module's
      760 (a media query cannot read `var()`, per design decision 3); verify the test fails when a
      literal is reintroduced.

## 6. Opening, closing, focus and the two events

- [x] 6.1 Add the open and close behaviour: opens only while the gate is free, closes on the ×
      button, on Esc with the default prevented, and leaves nothing behind; verify tests for
      free → open, open → closed by each route, and that no window opens while the gate is busy.
- [x] 6.2 Close on a full outside click by comparing the press target with the release target;
      verify tests that press-outside/release-outside closes, and that press-outside/release-inside
      and press-inside/release-outside both leave the window open.
- [x] 6.3 Add the focus trap: focus on the window itself at open with no ring, the first Tab to the
      first card, the explicit ring cards → close → first card with Shift+Tab reversing it, and
      focus restored to the previously focused element on close; verify tests for each hop of the
      ring in both directions and for the restore.
- [x] 6.4 Emit the two events as plain values — "service chosen" with the service id, closing at
      once; "not available" with the name, leaving the window open — together with the brief's four
      message texts; verify tests that each event fires exactly once per activation, that choosing
      closes and a coming-soon activation does not, and that the texts match the brief.

## 7. Wiring, the check and the browser

- [x] 7.1 Wire it at `web/src/game-page.ts`: `onGateClicked` opens the window and sets the gate to
      `service-window-open`, closing returns it to `free`, and the two events become the page's log
      lines (brief decision 10); verify a test covers the open-and-restore round trip and that
      `web/src/game-page.source.test.ts` still passes unchanged, `web/game.html` being untouched.
- [x] 7.2 Run `npm run check` on Node 26.13.1 and verify every workspace passes, reporting the new
      web test count against the 864 it stands at today.
- [x] 7.3 Do the by-hand browser round of the brief's "How to check the rebuild", all five steps at
      1440 × 900 and pixel ratio 1 — placement and size against `03b-window-open.png`, type and
      colour, the hover, focus and coming-soon states, closing and the camera, and 900 × 900 for the
      narrow case — and verify each, recording what passed, what was deferred and why. Any pixel
      reading needs the Display-P3 → sRGB conversion first.

      **Done 2026-12-06. Passed:** the window centred over the dimmed scene, the 2 × 2 cards with
      their icons, the Market data report reading "from 0.25 EUDemo · Instant · 3 agents available"
      — the price and the count arriving from the catalogue, which is what decision 3 is for — three
      amber coming-soon cards, no focus ring on open (decision 6), and nothing in the bottom 140 px.
      **Deferred to the video run**, and listed in `handoff/obligations.md`: hover on both kinds of
      card, the Tab ring, the three ways of closing with the camera still behind the dim, and the
      narrow window. All four are held by test — which is why the round stopped rather than being
      blocked — and what no test can give is the look of them.

## Workflow follow-up

- Archive the change once section 7's by-hand round has passed and been recorded, with
  `openspec validate --all --strict` (never the bare form, which is a silent no-op).
- Update `docs/handoff/status.md`, `next.md` and `obligations.md` with what the round settled and
  what it deferred, and correct `next.md:104-123`, which still calls `game-torii` unapplied.
