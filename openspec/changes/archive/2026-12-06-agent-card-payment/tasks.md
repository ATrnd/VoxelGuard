# Tasks

Use the Node in `.nvmrc` (26.13.1) for every command. **Stop after each
section**: run `npm run check`, commit, push, report
`Tasks: <ids> · Tests: <count> · Commit: <hash> · Blocking: <none/what>`, and
wait for the go-ahead before the next section. Every guard is probed in the
failing direction, and the probe itself is checked by breaking the thing it
guards and confirming exactly the expected tests fail.

**No task here pays.** The live checks stay behind `VG_ALLOW_LIVE_PAYMENT=yes`
and are excluded from `npm run check`. Only section 7 spends, by hand, once.

## 1. The explorer link, built in one place

- [x] 1.1 Add the transaction-link builder to the card's DOM-free figures module
      (beside `web/src/ui/agent-card-view.ts`'s existing numbers home), building
      `https://ccdexplorer.io/testnet/transaction/<hash>` and nothing else. It
      takes a transaction and gives a link or nothing. Verify: a new DOM-free
      test covers a real-shaped 64-hex hash, nothing, an empty value, a
      too-short value, a non-hex value and one with a path separator in it —
      each of the last five giving no link.
- [x] 1.2 Probe it in the failing direction: make the builder accept any
      non-empty string and confirm exactly the malformed-hash tests fail, then
      restore. Verify: the host appears in that one module only, asserted by a
      source test that reads the other card modules as text and finds
      `ccdexplorer` in none of them.

## 2. A failure stops claiming what it cannot know

- [x] 2.1 Add the fourth outcome to the game core's payment port in
      `web/src/game/payment.ts:18-47` — unsure, carrying a reason and no
      transaction reference — and keep the recordable-data proof passing.
      Verify: the plain-data compile-time assertion still holds, and a test
      round-trips an unsure outcome through text unchanged.
- [x] 2.2 Stop the collapse in `web/src/services/payment.ts:128-135`: `unknown`
      maps to unsure and loses the `"; it may still have moved value"` suffix,
      which the card's own text replaces; `refused` still maps to failed,
      because a refusal does mean nothing was signed. Verify: a test per server
      outcome over the five, asserting the mapped outcome and that no reason
      carries an appended clause.
- [x] 2.3 Make the widening a compile error rather than a silent pass — the
      consumer in `web/src/services/round-runtime.ts:430-437` becomes a `switch`
      with a `never` default. Verify: probe by removing the unsure case and
      confirming the typecheck fails, then restore. (This repo has widened
      `PaymentResult` before and got zero errors; that is what this task is for.)
- [x] 2.4 Carry unsure through the runtime so it is announced without being read
      as a failure, and record what the round does with it. Verify: a runtime
      test asserts an unsure answer leaves the round unpaid, announces no
      payment failure, and leaves the payment unresolved so it can be asked
      about again.

## 3. What is in flight names who is being paid

- [x] 3.1 Change `InFlight.paying` in `web/src/game/round-runtime.ts:40-47` from
      a boolean to the paying agent's id or none. Verify: the typecheck names
      every reader, and the three production sites are the ones in the design's
      decision 5 and no others.
- [x] 3.2 Update `web/src/services/round-runtime.ts` — the guard at `:375`, the
      set at `:393`, the clear at `:456` and the readout at `:632-638` — keeping
      the refusal `payment-already-running` exactly as it is. Verify: tests
      assert the agent is named while paying and none after, and that a second
      payment on a *different* agent is still refused with that same reason.
- [x] 3.3 Follow the shape in the dev harness readout at
      `web/src/dev/round-page.ts:573` so the harness still shows what is in
      flight. Verify: the existing readout assertions in
      `web/src/dev/round-page.test.ts` pass against the new shape.
- [x] 3.4 Re-word `round-runtime`'s "What is in flight is visible without being
      part of the game" to name the agent being paid, discharging the obligation
      `handoff/obligations.md` has carried since `agents`, and remove that entry
      from the obligations file. Verify: `openspec validate --all --strict`
      passes, and the two new scenarios are covered by 3.2's tests.

## 4. The card's payment texts and view model

- [x] 4.1 Put every payment text from the brief's state table into the card's
      figures module — the paying line, the pending line, the failed and unsure
      lines, "Paid · getting your report…", "Paid · report delivered", "Paid ·
      the report hasn't arrived yet.", "View payment ↗", and the Check again,
      Retry and Try again labels. Verify: a source test reads the other card
      modules and the stylesheet as text and finds none of those texts in them,
      matching import specifiers rather than words in prose (the trap
      `service-window` hit).
- [x] 4.2 Build the view model for all seven rows of the brief's state table,
      including that payment unsure and payment failed differ in both line and
      buttons, and that the price shown is the agent's own offer formatted as in
      the service window. Verify: a DOM-free test per row asserting pill text
      and tone, body lines, the link's presence or absence, and each button with
      its enabled state.
- [x] 4.3 Hide Send away while a payment is paying or unresolved, extending the
      "Not while busy" rule rather than adding a second one. Verify: tests
      assert Send away is absent in paying, pending and unsure, present in paid
      and in every failed state, and that × still hides in all of them.
- [x] 4.4 Keep the payment error's single full stop, which the existing
      requirement already guards, across the new lines. Verify: the existing
      doubled-full-stop test passes unchanged, plus one for a reason that
      already ends in a full stop reaching the unsure line.

## 5. The card flow drives the real payment

- [x] 5.1 Wire the card flow's `payRequested` port to the runtime's `payAgent`
      with the agent's own offer, and move the card to paying on the press.
      Verify: a flow test asserts one payment started per press, the paying
      state entered, and the button unpressable while it runs.
- [x] 5.2 Map each outcome onto its state — paid, pending, failed, unsure — and
      offer Retry only for failed. Verify: a flow test per outcome, including
      that unsure offers Check again and no Retry.
- [x] 5.3 Make Check again call `resolvePayment` and Retry call `payAgent`
      again. Verify: tests assert Check again asks for status exactly once and
      pays nothing — the payment port's `pay` is a stand-in that throws if
      reached — and that Retry starts one payment under a reference of its own.
- [x] 5.4 Follow the order's delivery on the paid card, with Try again calling
      the runtime's delivery retry. Verify: tests assert the three delivery
      lines, that the pill stays PAID through a delivery failure, and that Try
      again asks for delivery and never pays.

## 6. The page, and the flow driven without a browser

- [x] 6.1 Wire the game page's Pay, Check again, Retry and Try again to the card
      flow, and make the page read what is in flight so only the paid agent's
      card shows PAYING. Verify: `web/src/game-page.source.test.ts:188-196`
      currently asserts the page does *not* call `runtime.payAgent` — invert
      that assertion rather than deleting it, and add one that the page reads
      `inFlight`.
- [x] 6.2 Give `web/src/agent-card-round.test.ts` a stand-in payment port that
      answers instead of throwing, and a reference generator that mints a unique
      reference per attempt instead of the constant `order-never` at `:98` —
      two orders collide under it today. Verify: the existing five tests still
      pass.
- [x] 6.3 Drive the page flow as far as it goes without a browser, which is the
      obligation `agent-card` left: Verify → Pay → paid → delivered on the legit
      agent, against the **real** round runtime and the **real** card flow.
      Verify: Pay is refused `not-verified` on the villain and the stranger, and
      the card's rendered text for the paying, paid and delivered states is
      asserted under the `happy-dom` pragma the way
      `web/src/ui/agent-card.test.ts` already does.
- [x] 6.4 Record in `handoff/obligations.md` what of the page's wiring is still
      only read as text, and that the extraction stays scheduled after this
      change. Verify: the entry names `game-page.ts` and points at
      `handoff/next.md`.

## 7. The briefs, and the by-hand round

- [x] 7.1 Remove the three paying step texts from
      `docs/visual-spec/07-agent-card.md:189-190` and replace the state table's
      paying rows with 07b's, pointing at `07b-payment.md` as their authority.
      Verify: those three strings appear nowhere in `docs/`, `openspec/` or
      `src/`.
- [x] 7.2 **The by-hand round in a browser — this is the task that spends 0.25
      EUDemo.** Follow `07b-payment.md`'s "How to check the rebuild". Take the
      free pre-check against the stand-ins first to rule out a stale tab before
      anything is signed. Note the player's EUDemo and the facilitator's CCD
      before and after. Verify: every step of that list, and the player's EUDemo
      down by exactly 0.25.
- [x] 7.3 Write up what the round found, and move what it could not reach to the
      video run's owed list in `handoff/obligations.md` — pending and Check
      again, payment failed and Retry, delivery failed and Try again, and the
      card at the screen edge. Verify: `handoff/status.md`, `next.md` and
      `HANDOFF.md` say what is built and what is owed, and the archive is
      validated with `openspec validate --all --strict` (a bare `--strict` is a
      silent no-op).
