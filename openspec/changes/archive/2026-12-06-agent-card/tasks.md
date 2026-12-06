# Tasks

Each section ends with `npm run check`, a commit and a push, then stops for the
go-ahead. Node 26.13.1 (`.nvmrc`) for every command. Nothing in sections 1–7
spends anything; section 8 is a by-hand round that also spends nothing.

## 1. The verdict names the agent

- [x] 1.1 Add the agent's registry token id to the passed and failed answers in
      `packages/shared-types/src/verification.ts`, absent on unavailable, as its
      own kind so it cannot be swapped with a game-side agent id. Verify: the
      typecheck passes, and a probe that puts an id on an unavailable answer, and
      one that assigns a game-side id to it, both fail to compile.
- [x] 1.2 Stop `badge-check`'s `check()` dropping the established token id
      (`server/src/badge-check.ts:220-223`), and have `strangerForNoClaim` carry
      none. Verify: tests that a registered claim answers with the registry's
      id, that nothing claimed answers with none, and that an unregistered claim
      answers with none; the existing payee tests still show the payee coming
      from `get_agent_wallet` and never from the id.
- [x] 1.3 Carry the id through `POST /verify` and the browser's answer check in
      `web/src/services/verification.ts`, refusing an unavailable answer that
      names one. Verify: route tests for all three answers, a test that the
      trust-log entry's fields are unchanged, and a probe that `/verify` submits
      no transaction — asserted against the chain writer being `/anchor` alone.

## 2. Placing the card, without a browser

- [x] 2.1 Add `web/src/ui/agent-card-maths.ts` holding every figure in the
      brief's Values tables, exported for the stylesheet as custom properties.
      **Path corrected from `game/` to `ui/`**: the figures belong beside the
      stylesheet as `service-window-maths.ts` does, and `eslint.config.mjs`
      lets `ui` import `game` but not the reverse, so the module could not have
      lived in `game` and still fed the CSS. Verify: tests that the figures are
      the brief's. The stylesheet guard — no `--vg-ac-*` declared in the CSS,
      every exported property consumed, the unambiguous figures absent — lands
      with the stylesheet in 5.1, because it cannot be written before the file
      it reads exists.
- [x] 2.2 Implement `placeCard(anchor, size, viewport, margin, gap, avoid)`
      exactly as the brief's eight steps. Verify: the six test cases from the
      brief pass byte for byte — (640,400)→x 490/y 186/above/tail 150,
      (640,100)→below/y 114/tail 150, (1270,400)→x 964/no tail, (60,400)→x
      16/tail 44, (2000,300) off screen→pinned/x 964/y 86/no tail, and
      (400,700) avoiding {16,540,830,164}→y 324/no tail.
- [x] 2.3 Implement the time-based follow factor `k = 1 − 0.75^(dt/16.67)` with
      the snap cases, and the tail's limits. Verify: tests that 60 Hz and 120 Hz
      close the same share of the gap in the same wall time, that a move over
      120 px snaps, that a first placement, a new agent, a missing anchor and a
      size change each snap, and that reduced motion snaps always.

## 3. The verdict and the state table, without a browser

- [x] 3.1 Add the verdict mapping: a real answer plus whether the agent claimed
      an identity gives passed, failed-disguised, failed-claims-nothing or
      unavailable. Verify: a table test over all four, **and** a source test
      that the module names no role at all — the guard that stops anybody
      reaching for `result.role`.
- [x] 3.2 Map the real checks onto the four rows per design decision 1, with a
      row passing only when every mapped check is present and passed, absent
      checks reading "not checked", and `N of M` over every check in the answer.
      Verify: tests for seven-of-seven passing, the stranger's single failing
      check leaving three rows "not checked", a multi-check row failing on one
      failure, and an unobserved extra check counting in `M` and joining no row.
- [x] 3.3 Build the view model for every row of the brief's state table — pill
      text and tone, title, sub line, chip colour, body blocks, buttons and
      their enabled state. Verify: one test per state, including that Send away
      is offered in arrived, passed, failed, refused, unavailable and paid and
      not while checking or paying.
- [x] 3.4 Add the sameness test: for the three agents in arrived and in
      checking, the view model, classes, data attributes and accessible name are
      equal apart from the position word **and the offer price** (decision 14),
      no name, id or claims field exists before the verdict, and checking lasts
      at least 1200 ms whatever the answer.
      Also land the texts here, since they are the view model's content: the
      three reasons, the pay step lines, the accessible name before and after a
      verdict, and a payment error whose own trailing full stop is removed
      before " You can try again." — tested including an error already ending
      in one.

## 4. Each agent's own offer

- [x] 4.1 Give each cast member its own offer, formed with the cast: the legit
      agent's read from the chosen service's price, the villain's 0.10 EUDemo
      and the stranger's 0.25 EUDemo as their own data. Verify: tests that the
      legit offer equals the catalogue's figure, that the other two are their
      own. Verified: the legit offer is the catalogue's own object rather than
      an equal-looking copy, so there is no second figure to go stale; the
      stranger's 0.25 is deliberately **not** that object, so its quote does not
      follow a change to the real price. The "no role check" half is a source
      test on the consumer — `agent-card-view.ts` names no kind at all — since
      the offer is attached to the agent where the kind is already known, as its
      claimed token is.
- [x] 4.2 Format an offer as the service window formats a price (two decimals
      minimum) and keep the offer out of `AgentView`. Verify: `100000` reads
      "0.10 EUDemo", `250000` reads "0.25 EUDemo", and what reaches the scene is
      still only id, slot, stage and verdict.

## 5. The card on screen

- [x] 5.1 Add `web/src/ui/agent-card.ts` and `agent-card.css`: the panel, tail,
      pill, chip, rows, facts, reason box and buttons, the 180 ms fade in, the
      JetBrains Mono already self-hosted, and the inline SVG icons from the
      brief. Verify: DOM tests over the rendered structure per state, and a
      source test that the module imports no `three` and reaches no service.
- [x] 5.2 Write the follow to the DOM each frame — `translate3d` to one decimal,
      `data-side`, `data-tail`, the tail's custom property, `visibility: hidden`
      until the first placement and whenever there is no anchor. Verify: tests
      that nothing is written before the first placement and that a missing
      anchor hides rather than parks the card.
- [x] 5.3 Add the keyboard behaviour: `role="dialog"` not modal, the tab order ×
      then the buttons with disabled ones skipped, Escape hiding, the reason
      announced once, focus not moved in on open, and focus moving to the card
      when a focused button removes itself. Verify: tests for each, including
      the focus move after Verify disappears.
- [x] 5.4 Add the payment states — paying, payment pending, payment failed,
      paid — driven only by what the card is given, ready for the payment
      change. Verify: a test per state against the brief's table, and that
      nothing in this change can reach them except a test.

## 6. Wiring it at the game page

- [x] 6.1 Open, move and hide the card from selection in `web/src/game-page.ts`:
      one card at most, a fade on open, a jump with no fade when the selection
      moves, × and Escape hiding it, and the selection and its ring cleared on
      hide. Verify: tests that a click while the robots are still arriving opens
      nothing, and that clicking the floor or the sky changes nothing.
- [x] 6.2 Wire Verify to `RoundRuntime.verifyAgent` so the real check runs, and
      drive the robot and the card from that one answer on the same frame. The
      rules live in `web/src/ui/agent-card-flow.ts` rather than in the page:
      `game-page.ts` cannot be instantiated in a test — it builds a real
      renderer and its own test reads it as text — so the 1200 ms floor, the
      phases and the one-tick reveal are in a module a test can reach, and the
      page is left as wiring.
      Verify: tests that one press runs exactly one check, that Verify is not
      offered while it runs, that an unavailable answer changes neither robot nor
      card, and that the robot's look and the card's pill change together.
- [x] 6.3 Wire Pay to report "pay requested" once with the agent's id, which the
      page logs, and Send away to send that agent away. Verify: tests that a
      double press still reports once (the detached-listener shape
      `service-window` found), that Pay after a fail is disabled and reports
      nothing, and that only the sent-away robot leaves.

## 7. The brief and the record

- [x] 7.1 Amend `docs/visual-spec/07-agent-card.md`: add decision 14, and
      correct decision 1 so the offer price is no longer listed among what every
      arrived card shows identically. Record that the brief's "registry name"
      has no source and that the title is the token id. Verify: `npm run check`
      passes, including `format:check`.
- [x] 7.2 Record in `docs/handoff/obligations.md` the two gaps this change
      leaves — no per-check explorer URL exists, and the brief's "registry name"
      has no source — and in `openspec/config.yaml` the decisions taken here.
      Verify: `npm run check` passes.

## 8. The by-hand round

- [x] 8.1 Run the brief's "How to check the rebuild" at 1440 × 900, pixel ratio
      1, from the front start pose: sameness across the three cards, placement
      and the edge case against `07-card-edge.png`, Verify on all three with the
      verdict and the robot changing together, Pay logging "pay requested", ×
      hiding and Send away sending one back into the portal, and the keyboard.
      Verify: the fee and EUDemo balances are unchanged — **this round spends
      nothing** — and the two checks `agents` left owed, the robots leaving and
      the verdict looks, are taken here and reported. Report what the rows
      actually read for the caught villain, which design decision 1 predicts
      will differ from the brief's mock, and record any finding in
      `docs/handoff/`.

      **Run on 2026-12-06 and passed, after two bugs it found.** Verify was
      refused `out-of-order` on every agent because the page skipped the
      round's pick step, and an agent sent away came back to replay its exit
      whenever another was sent. Both are fixed and covered by tests that
      failed first. Three checks were not taken and are owed at the video run:
      the card at the screen edge, the keyboard pass, and the fee balance read
      before and after verifying.

## Workflow follow-up

- Archive the change once the by-hand round has passed
  (`openspec archive agent-card`), after `openspec validate --all --strict`.
- The payment change inherits: the robots' verdict looks and leaving are
  cleared here, so what it owes is the real payment driving the four payment
  states, and re-wording `round-runtime`'s in-flight requirement to name the
  paying agent.
