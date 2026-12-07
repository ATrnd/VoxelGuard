# Tasks

Use the Node in `.nvmrc` (26.13.1) for every command. **Stop after each
section**: run `npm run check`, commit, push, report
`Tasks: <ids> · Tests: <count> · Commit: <hash> · Blocking: <none/what>`, and
wait for the go-ahead before the next section. Every guard is probed in the
failing direction, and the probe itself is checked by breaking the thing it
guards and confirming exactly the expected tests fail.

**No task here anchors, signs, pays or reaches the chain.** Nothing in this
change spends, and nothing in it calls the Anthropic API, so no live gate is
touched.

`docs/visual-spec/03-torii-gate.md` is the authority for the gate's shape and
`docs/visual-spec/02-grid.md:45` for #3ee07a; `#14171f` is the page background
from `docs/visual-spec/01-scene-camera-lighting.md:40`. **There is no brief for
the favicon** — nothing in the visual spec says what the icon should be, which is
why it was a decision rather than a task. The decision is recorded in task 5.1
and the icon is derived from `web/src/assets/torii-boxes.json`, never drawn
freehand.

## 1. The icon, derived from the gate

- [x] 1.1 Add a script that reads `web/src/assets/torii-boxes.json`, projects the
      front elevation onto a 16-unit square grid, snaps every box to whole units
      so no bar is thinner than one unit, and emits an SVG: one `#14171f`
      background rect, then one `#3ee07a` rect per column of the gate, and
      nothing else — no text, gradient, blur or stroke. Verify: its own tests
      drive it over the real box list and over a stand-in list, and assert the
      emitted SVG has a square `viewBox`, exactly two colours, every rect on
      whole units, and no `text`/`gradient`/`filter`/`stroke` anywhere.
- [x] 1.2 Run the script and commit `web/public/favicon.svg`, creating
      `web/public/`. Verify: a test reads the committed file from disk and
      asserts it is byte-identical to what the script produces now, so a gate
      change cannot silently leave the icon stale.
- [x] 1.3 Probe the two guards in the failing direction: hand-edit a rect off the
      unit grid and confirm 1.1's snapping test fails; hand-edit the committed
      SVG and confirm 1.2's identity test fails, and only it. Restore both.
      Verify: the expected tests fail, named, and nothing else does.

## 2. The harness's page of its own

- [x] 2.1 Add `web/dev.html`: a plain document, no `<style>`, no chrome, nothing
      but a host element and `/src/dev-page.ts`. Add `web/src/dev-page.ts` doing
      exactly what `web/src/main.ts` does today for the harness — in development
      only, the dynamic import of `./dev/index` — and nothing else: no
      placeholder, no markup of its own. Verify: a source test reads
      `web/dev.html` off disk and asserts it holds no `<style`, no `<canvas`, no
      `#14171f` and no `.css`, mirroring the plainness guards
      `web/src/game-page.source.test.ts` already applies.
- [x] 2.2 Name `web/src/dev-page.ts` in `eslint.config.mjs`'s `dev-entry` pattern
      list, ahead of the `web/src/*.ts` fall-through, leaving the `entry` policy
      untouched. Verify: `npm run lint` passes, and the comment above the
      patterns is updated to say two files land in `dev-entry` and why.
- [x] 2.3 Add `dev.html` to the Vite input map in `web/vite.config.ts` beside the
      existing entries. Verify: a test asserts the input map names the documents
      this change expects, and `npm run build -w web` emits `dev.html`.
- [x] 2.4 Probe the boundary: from `web/src/game-page.ts`, add an import of
      `./dev/index` and confirm lint refuses it; from `web/src/dev-page.ts`,
      confirm the same import is permitted. Revert the probe edit. Verify: lint
      fails on the first and passes on the second, which is `game-scene`'s "the
      game page cannot reach the harness" scenario still holding.
- [x] 2.5 Check the harness still works at its new address by hand: open
      `/dev.html` and see an empty page, then `/dev.html?dev-round` and play a
      round through the harness as before. Verify: the harness mounts, the page
      behind it is bare, and `web/src/dev/round-page.test.ts` passes untouched.

## 3. The root document becomes the game page

- [x] 3.1 Move `web/game.html`'s content into `web/index.html` — the inline
      `<style>` with `margin: 0`, `height: 100%`, `background: #14171f` and
      `overflow: hidden`, the full-window host element, and
      `/src/game-page.ts` — then delete `web/game.html` and `web/src/main.ts`
      with the placeholder it renders, and drop both from the Vite input map.
      Verify: `npm run build -w web` emits `index.html` and `dev.html` and no
      `game.html`.
- [x] 3.2 Rewrite the head guards in `web/src/game-page.source.test.ts`: the
      `describe('game.html')` block's assertions move onto `index.html` — the
      four style declarations, the host element, `/src/game-page.ts`, no
      `rel="stylesheet"`, no `.css`, and no `dev-round` or `/src/dev` — and the
      old `describe('index.html')` plainness block at `:472`–`:490` is replaced
      by the `dev.html` guards from 2.1 rather than deleted. Verify: every
      assertion that existed before still exists somewhere, pointed at the
      document that now owns it; the count of guards does not drop.
- [x] 3.3 Probe each moved guard by breaking what it guards: remove the
      background declaration, then the host element, then add a `dev-round`
      string to `index.html`, confirming exactly one expected test fails each
      time. Restore after each. Verify: the named tests fail one at a time and
      nothing else does.

## 4. The icon on both pages

- [x] 4.1 Link `/favicon.svg` from `web/index.html` and `web/dev.html` with
      `<link rel="icon">`, and from nothing else. Verify: the source tests on
      both documents assert the link is present and that neither document gained
      a stylesheet or a `.css` reference, so `game.html`'s old no-stylesheet
      guard still means what it meant.
- [x] 4.2 Confirm by hand that nothing asks for an address the pages never named:
      open each page with the browser's network panel and check there is no
      request for `/favicon.ico` and no 404. Verify: the request list holds
      `favicon.svg` answered 200, and no icon 404 on either page.
- [x] 4.3 Judge the icon at its real size in a browser tab, at 16 px: both
      pillars and the top beam separate, and the opening between the pillars
      still visible. Verify: `page-chrome`'s "Drawn small" scenario holds on
      screen. If it does not, thicken to whole voxel columns and re-run section
      1; add a PNG only if a browser refuses the SVG, and only then.

      The original wording of this task asked for "both crossbeams" and the gap
      between them. The gate has one top beam with upturned tips and an antenna
      above it — `docs/visual-spec/03-torii-gate.md:56` — so that criterion
      described a torii in general and not this one. Corrected 2026-12-07,
      together with the two `page-chrome` scenarios that repeated it.

## 5. Specs, docs, and the by-hand round

- [x] 5.1 Record the favicon decision — a voxel torii gate in #3ee07a on
      #14171f, derived from the gate the scene draws — in
      `docs/handoff/decisions.md` with the date and the reasoning, add it to
      `openspec/config.yaml`'s decided list, and remove the favicon entry from
      `docs/handoff/next.md:305` and `docs/handoff/obligations.md:862`. Verify:
      no file still calls the favicon unsettled, and the open-decisions list
      still reads "None open".
- [x] 5.2 Update every place that quotes the old addresses: `README.md:91`,
      `web/src/dev/README.md:12,20`, `docs/handoff/next.md:312` (the owed item
      is done and comes out), and `docs/handoff/status.md:818`. Verify: a grep
      for `game.html` and for `?dev-round` on the root finds no stale
      instruction anywhere in the repo.
- [x] 5.3 Sync the three delta specs into `openspec/specs/` — `page-chrome` as a
      new capability, the two modified requirements in `game-scene` and
      `dev-round-page`. Verify: `openspec validate --strict` passes on the
      change, and the modified requirements read in the main specs as they do in
      the deltas.
- [x] 5.4 Play one full by-hand round in a fresh `npm run dev`, from a cold
      browser rather than a bookmark: `/` opens the game page with no filename
      typed and no redirect, `/?dev-round` still opens the game page and not the
      harness, `/dev.html?dev-round` opens the harness, and the icon is on both
      tabs. Verify: all four, plus the scene looks exactly as it did before —
      this is the step a stand-in cannot do, since no test constructs a URL map.
- [x] 5.5 Confirm the production build still excludes the harness: build, then
      search the output for the harness as `dev-round-page`'s "Looking for it in
      what players receive" scenario requires. Verify: no part of the harness
      appears in `web/dist`; if a named `dev.html` input drags it in, drop that
      input from the production build and re-check.

**Sections 2, 4 and 5 — by hand, 2026-12-07. Passed.** `/` opens the game page
with the favicon in the tab; `/dev.html?dev-round` opens the harness and
`/dev.html` alone is blank; `?dev-round` on `/` does nothing, which is the new
`dev-round-page` scenario seen rather than argued; `favicon.svg` answered 200
with no request for `/favicon.ico` on either page. The production preview served
both pages on 5173, so the built pages share the one `WEB_ORIGIN`.

Nothing spent: no payment, no anchor, no chain call, and no Anthropic request.

## Workflow follow-up

- Archive the change once the by-hand round and `npm run check` have both
  passed, and add the archive line to `docs/handoff/status.md`.

## Findings worth carrying

- Nothing in the suite constructs a Vite server or a URL map, and
  `web/src/game-page.ts` cannot be instantiated at all, so "the root URL opens
  the game" is only ever verified in a browser. Both of `agent-card`'s by-hand
  bugs lived in that same gap.
- The game page's wiring, lifted out so a test can construct it, stays deferred
  (`docs/handoff/next.md:325`). This change makes it slightly more valuable, not
  less: the swap is now guarded only by source-text tests.

- **A spec can invent a visual as easily as code can, and this one did.** The
  `page-chrome` delta asked the icon to show "both crossbeams" with "the gap
  between the crossbeams" visible. The gate has neither: one top beam with
  upturned tips, and an antenna above it
  (`docs/visual-spec/03-torii-gate.md:56`). The requirement was written from an
  idea of a torii rather than from this one, and it was unsatisfiable until it
  was corrected against the brief. The rule about not inventing visuals was
  being obeyed in the code and broken in the requirement at the same time.

- **The gate is not a bare torii, and a 16 px frame cannot hold it.** It carries
  a head, a visor and a 49-box glyph between the pillars; projected whole, the
  opening fills in and the icon reads as a solid band over two legs. Keeping
  only the pillars and the beam run is what makes it a gate at that size, and
  the beam's upturned tips survive. The selection is one exported line,
  `isGateStructure`, so it can be probed rather than trusted.

- **Four guards have now failed on their own prose.** This change added two:
  `index.html`'s chrome comment says the chrome must not be on `dev.html`, and
  `vite.config.ts`'s comment says why Vite's 4173 is refused — a bare grep found
  both words in the explanations. `pageMarkup` strips HTML comments for the same
  reason `pageCode` strips TypeScript ones. Any new absence assertion over a
  file this repo writes prose into should strip comments first, by default.

- **`git checkout` over uncommitted work destroyed work a second time.** Probing
  the preview-port guard before committing it reverted `vite.config.ts` to HEAD,
  which did not yet have the `preview` block. It was rewritten from context and
  the probes re-run from a commit, but the standing rule in `CLAUDE.md` exists
  because of exactly this, and reading it is not the same as following it.
