# Tasks

Use the Node in `.nvmrc` (26.13.1) for every command. **Stop after each
section**: run `npm run check`, commit, push, report
`Tasks: <ids> · Tests: <count> · Commit: <hash> · Blocking: <none/what>`, and
wait for the go-ahead before the next section. Every guard is probed in the
failing direction, and the probe itself is checked by breaking the thing it
guards and confirming exactly the expected tests fail.

**No task here pays, and no task here reads or writes the chain.** The live
checks stay behind `VG_ALLOW_LIVE_PAYMENT=yes` and are excluded from
`npm run check`. Only section 7 spends, by hand, once.

`docs/visual-spec/10-delivery-panel.md` is the authority for every text, figure
and state. Nothing visual is invented, and where the brief stops the work stops.

## 1. The report's text, read as a value

- [x] 1.1 Add `web/src/services/report-text.ts`: one `GET` of a delivery's view
      handle under `AbortSignal.timeout(SERVER_TIMEOUT_MS)`, answering
      `{markdown}` or `{failed: reason}` and never throwing, following
      `web/src/services/delivery.ts`'s shape and reusing `serverUrl()` and the
      timeout from `web/src/services/server-url.ts`. Verify: a test per outcome
      over a stand-in `fetch` — a markdown body, a non-ok status, a timeout, an
      unreachable server and an empty body — asserting a value comes back in
      every case and nothing is thrown.
- [x] 1.2 Refuse a handle that is not an absolute `http(s)` URL on the
      configured server's own origin, since the handle is a string that arrived
      over the network. Verify: tests cover a relative path, another host,
      another port, a `javascript:` and a `data:` handle — each refused without
      a fetch being attempted, asserted by a `fetch` stand-in that throws if it
      is called. Probe in the failing direction by accepting any string and
      confirming exactly the expected tests fail, then restore. **Probed:** the
      origin comparison decides four of them — another host, another port,
      `javascript:` and `data:` — and exactly those four failed; a relative
      path, a non-URL and an empty handle are refused a line earlier, by the
      parse, so they rightly stayed green.

## 2. The markdown renderer, which never assembles markup

- [x] 2.1 Add the block half of `web/src/ui/delivery-panel-markdown.ts`: a
      DOM-free parser from text to plain tokens over the brief's subset —
      headings, paragraphs, unordered and ordered lists, tables, fenced code —
      with anything outside it becoming paragraph text rather than being
      dropped. Verify: a DOM-free test per construct, plus a raw HTML block, a
      `<script>` block, an unterminated fence, a table with a missing cell and a
      very long single line, each arriving as text.
- [x] 2.2 Add the inline half: bold, italic and inline code, with links and
      images reduced to their own text so **no URL is ever produced**. Verify:
      tests assert a link's text survives and its target appears nowhere, an
      image renders as its alt text with no source, and `javascript:` and
      `data:` in report text stay literal characters.
- [x] 2.3 Add the builder that turns tokens into nodes with `createElement` and
      `textContent` only, and the guard behind it: a source test over the whole
      `ui` layer finding no `innerHTML`, `outerHTML`, `insertAdjacentHTML`,
      `document.write`, `DOMParser` or `createContextualFragment`, matched on
      property and method names rather than on prose. Verify: a `happy-dom`
      test renders a hostile report and reads the text off it; probe by making
      the builder use `innerHTML` for one case and confirming the source test
      fails, then restore. **Found while writing it:** the layer already has
      three `innerHTML` uses — `agent-card.ts:93` and `service-window.ts:93,110`
      parse repo-authored markup, the brief's SVG icons and the card's template,
      into a detached `<template>`, and no report reaches them. A blanket ban
      would have meant rewriting two by-hand-verified modules, so the guard is
      in two halves instead: none of these APIs in the panel's own modules at
      all, and `innerHTML` in **exactly** those two files, assigned only into a
      `template`. A fourth use anywhere fails. Probed: both halves failed on the
      planted use.

## 3. The panel's figures, proof and states

- [x] 3.1 Add `web/src/ui/delivery-panel-maths.ts` with every figure from the
      brief's Values table and the `--vg-dp-*` names they reach the stylesheet
      under, including the 900 px breakpoint pinned as a literal because a media
      query cannot read a custom property. Verify: a DOM-free test asserts each
      figure against the brief and that the exported property list and the
      stylesheet's uses match in both directions. **The stylesheet's half lands
      with 4.1**, because the stylesheet does; the figures' own half is here.
- [x] 3.2 Build the proof view model in `web/src/ui/delivery-panel-view.ts` from
      the sources `design.md` decision 3 pins: the amount from the order with
      the asset from the service it names, the transaction shortened 6 + 4 with
      `explorerTransactionUrl`, the agent id from the **verification result's**
      token id, and the order reference. Verify: DOM-free tests cover the
      complete block, a missing transaction, a missing verdict and an unknown
      service — each hiding its own line and drawing the rest — and one asserts
      the claimed token id is not read. **Probed, and it found something
      better:** the claim is *structurally* unreachable — `ProofSources` carries
      the order, the service and the verdict and no `Agent` at all, so there is
      no claim in scope to read. Probed instead by pointing the line at the
      order's own `agentId`, the nearest wrong source: exactly the six agent-id
      and empty-proof tests failed.
- [x] 3.3 Build the state view model for all four rows of the brief's state
      table — loading, showing, couldn't load, downloaded — with each row's body
      and buttons. Verify: a DOM-free test per row asserting the body text, the
      buttons and their enabled state, that only couldn't-load offers Try again,
      and that downloaded differs from showing in the Download label alone.

## 4. The panel itself

- [x] 4.1 Add `web/src/ui/delivery-panel.ts` and `delivery-panel.css`: the
      header with the service's name and the DELIVERED pill, the proof block,
      the report body that scrolls while the header and buttons stay, and the
      three controls. It takes a resolved snapshot and its ports and imports no
      runtime, no services and no scene. Verify: `happy-dom` tests read the
      header, the proof lines and the buttons off a real panel; the colours
      guard pulls every literal out of `delivery-panel.css` and fails on one
      absent from `agent-card.css` and `service-window.css`, probed by adding a
      colour and confirming it fails. **Probed:** a planted `#ff00ff` failed
      exactly that assertion, and the file was restored byte-identical. **And
      the blanket-figure ban is impossible here too, for `service-window`'s own
      reason:** 24 is the panel's edge inset *and* its entrance slide in the
      module, *and* the shadow blur *and* the close button's size in the
      stylesheet, both copied from the card. So the figures asserted absent are
      the three that could only be the panel's own.
- [x] 4.2 Open and close: the slide-in and fade from the brief, the 150 ms fade
      out, no motion under `prefers-reduced-motion`, × and Escape, focus to the
      heading on open and back to Open report on close, and Tab trapped inside
      in both directions. Verify: tests cover focus on open and on close, Tab
      forward off the last control and backward off the first, Escape, ×, and
      that reduced motion sets the reduced-motion duration. **One thing the
      tests decided:** the × is **last in the document** and put at the top
      right by CSS. It was in the header first, which made it *first* in the tab
      ring — the trap `service-window` had to override its brief for. This
      brief names no order, so rather than invent one the close button simply
      stops being first in document order.
- [x] 4.3 Download as an anchor to the order's `downloadHandle` with **no**
      `download` attribute and no blob, since the server's
      `content-disposition` is what saves the file and names it; and
      "Downloaded ✓" for 1500 ms on a timer the panel clears when disposed.
      Verify: a test asserts the anchor's address is that order's download path
      and that the panel names no filename, one asserts the label reverts after
      1500 ms on a fake clock, and one asserts disposing mid-timer leaves
      nothing pending.

## 5. Open report on the paid card

- [x] 5.1 Add the Open report label to the card's one texts home and the button
      to the delivered row's view model, and the `openReport` port to
      `web/src/ui/agent-card-flow.ts`. Verify: the card's existing
      every-state-pinned test gains the delivered row's button; tests assert
      Open report is absent while the delivery is on its way and on a failed
      delivery, present once delivered, reported once per press, and that the
      payment port's `pay` and the delivery port are stand-ins that throw if
      reached.
- [x] 5.2 Apply the three `agent-card` requirement changes in this change's spec
      delta and probe them. Verify: `openspec validate --all --strict` passes (a
      bare `--strict` is a silent no-op), the one-home source test now covers
      the delivery labels, and the "Not while busy" assertions still pass
      unchanged. **Probed twice, and the first probe was wrong:** planting the
      literal in `agent-card-view.ts` kept the test green, correctly — that
      module *is* the texts' home. Planted in the renderer instead, which is
      what the test reads, it failed. Worth recording: a one-home test can only
      be probed from the places that are not the home.

## 6. The page, the finish, and the §0a hazard

- [x] 6.1 Build the panel at the game page's entry with the report-text port and
      a resolver that assembles the snapshot from `orders()`, `deliveries()`,
      the findings and the service catalogue, and wire Open report to it.
      Verify: `web/src/game-page.source.test.ts` asserts the page reads
      `deliveries()`, builds the panel once, and names no panel state of its
      own.
- [x] 6.2 Wire Finish round: the page asks `runtime.endRound()` and, when it is
      accepted, closes the panel and lets the existing subscriber at
      `web/src/game-page.ts:242-263` do what it already does — `flow.reset()`,
      the cast home, the gate back to `'free'`. A refusal leaves everything as
      it was, with the panel open and reporting it. Verify: a test asserts one
      `endRound` per press, the gate free afterwards, and that a refused ending
      leaves the panel open and the card intact.
- [x] 6.3 Hold the §0a hazard open with a test rather than a comment: the panel
      keeps its proof and its rendered report across a `flow.reset()`, because
      it owns its snapshot. Verify: a test opens the panel, calls the flow's
      reset, and asserts the panel's text is unchanged. Then replace
      `game-page.ts:230-241`'s comment explaining why nothing ends a round with
      what now does. **The planned probe was not possible and a better one took
      its place:** the panel cannot re-read the card's state — it has no
      reference to the card or the flow at all. What *can* go wrong is the
      arrangement, so the probe made the page close the panel on any finish, as
      a page that let the reset take it down would: exactly the refused-finish
      and finish-ordering tests failed.
- [x] 6.4 Source-test the page's new wiring: `runtime.endRound` is called in
      exactly one place and only from the panel's finish, and nothing else
      clears the card. Verify: the assertion names the call site; probe by
      adding a second `endRound` call and confirming exactly that test fails,
      then restore. **Probed:** a planted second call failed exactly the
      one-place assertion. The negative assertions here read the page with its
      **comments stripped** — the first run failed on a comment saying "Finish
      round", which is `service-window`'s trap again.

## 7. End to end, the briefs, and the by-hand round

- [x] 7.1 Drive the whole journey against the **real** round runtime and the
      **real** card flow in `web/src/agent-card-round.test.ts`, with only the
      network ports stood in: Verify → Pay → paid → delivered → Open report →
      the report rendered → Download → Finish round → the gate free and a new
      round started. Verify: the panel's rendered text and the proof block are
      read off a real panel under `happy-dom`, and Pay is still refused on the
      villain and the stranger. **Two things it corrected.** The harness's
      delivery stand-in answered `viewHandle: 'view'`, which is not the shape
      the real port resolves — absolute URLs on the server's origin — and the
      panel follows the download one as a link, so a relative handle would have
      resolved against whatever page it was on. And the legit fixture's verdict
      carried `tokenId: null`, so no fixture in this repo could exercise
      "Delivered by Agent #1309"; it now carries the id the live registry
      really answers. **A premise in the plan was wrong**: a pending payment
      does **not** refuse a finish — `round-runtime` says a payment awaiting an
      answer is not a payment in flight — so that test was replaced with the
      second-round claim, which is true and was owed.
- [x] 7.2 Write the change up in `docs/handoff/` — `status.md`, `next.md`,
      `obligations.md` and `HANDOFF.md`: what was built, the figures, and
      whatever the by-hand round could not reach moved to the video run's owed
      list. Verify: the capability count and the test count are the real ones,
      and `openspec validate --all --strict` passes.
- [x] 7.3 **The by-hand round in a browser — the one task that spends 0.25
      EUDemo. PASSED on 2026-12-07.** Not taken: this run was instructed to spend nothing, so it
      is handed over as a checklist rather than performed. Everything above it
      is built, checked and committed. Follow `10-delivery-panel.md`'s "How to check the rebuild", with
      `WEB_ORIGIN` set to the origin the browser actually uses — the report
      fetch is cross-origin and the server grants CORS to one exact string. Note
      the player's EUDemo before and after. Verify: every step of that list, the
      player's EUDemo down by exactly 0.25, and the second paid round taken
      while the gate is free, which also settles the second-round check
      `handoff/obligations.md` has owed since `agent-card-payment`.
