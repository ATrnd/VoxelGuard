# Tasks

Use the Node in `.nvmrc` (26.13.1) for every command. **Stop after each
section**: run `npm run check`, commit, push, report
`Tasks: <ids> · Tests: <count> · Commit: <hash> · Blocking: <none/what>`, and
wait for the go-ahead before the next section. Every guard is probed in the
failing direction, and the probe itself is checked by breaking the thing it
guards and confirming exactly the expected tests fail.

**No task here anchors, signs, pays or reaches the chain.** There is no
automated age check in this repo and this change adds none; the live checks stay
behind `VG_ALLOW_LIVE_PAYMENT=yes` and outside `npm run check`. **Only section 7
spends, by hand, once: two anchors, about 4.43 CCD each.**

`docs/visual-spec/11-age-lock.md` is the authority for every text, figure and
state. Nothing visual is invented, and where the brief stopped the work stopped:
**both of the things it assumed and the code could not give were answered on
2026-12-07** — the unlocked line reads "Age proven · request recorded on chain"
with **View record ↗** over the request anchor, the audit anchor stays off the
browser, and decision 5 gained a seventh row for the server's `failed` outcome,
with no Try again.

**Done, 2026-12-07.** Every section but the by-hand round, which is handed over
as a checklist because this run was instructed to spend nothing. Five findings
worth carrying are at the bottom of this file.

## 1. The flow, lifted out of the harness

- [x] 1.1 Move the step machine from `web/src/dev/age-panel.ts` into
      `web/src/services/age-flow.ts` with its behaviour unchanged: the five
      steps, `CANCELLABLE`, the `AgeSpend` ladder, and the order of ability →
      connect → begin → wallet → judge. No DOM in it, and nothing in it
      formats a sentence. Verify: `web/src/dev/age-panel.test.ts` passes
      unchanged apart from import paths, and the new module's own tests drive
      every step transition over stand-in wallet and age-check ports that throw
      if they are reached out of order. Nothing in the suite touches the network.
- [x] 1.2 Leave `age-panel.ts` as the harness's view of the lifted flow, and
      hold the one-home rule with a source test: the step names and the spend
      ladder appear in `age-flow.ts` and nowhere else in `web/src`. Verify: the
      harness's four named waits still read exactly as they did, asserted
      against the strings `age-panel.ts` already pins; probe by declaring a
      second step union in `age-panel.ts` and confirming exactly the one-home
      test fails, then restore.

## 2. The texts, and the answer mapping

- [x] 2.1 Add `web/src/ui/age-lock-maths.ts` with every text and figure from the
      brief — the explanation, the six states' lines, decision 5's seven
      messages, the badge and pill labels, the official install URL
      `https://www.concordium.com/wallet`, and the `--vg-al-*` names the figures
      reach the stylesheet under. Verify: a DOM-free test asserts each string
      against the brief, including decision 5's **seventh** row for the server's
      `failed` outcome, added 2026-12-07.
- [x] 2.2 Add the answer mapping to `web/src/ui/age-lock-view.ts`: a pure
      function from `WalletAbility`, `WalletConnection`, `ProofAnswer`,
      `AgeBegun`, `AgeJudged` and `AgeOutcome` onto exactly one state and one
      message, each with an exhaustive `switch` and a `never` default. Verify: a
      test per member of all six unions, asserting the state, the message and
      whether Try again is offered; probe by removing one case and confirming
      the typecheck fails rather than a branch going silently missing.
- [x] 2.3 Assert the two claims the table cannot make for itself: **no outage
      ever reaches a refusal's message** — every `unreachable`, `unreadable`,
      `refused` and `unavailable` answer lands on "Nothing was decided" — and
      **the word failed appears on no card**. Verify: both as their own tests
      over every mapped answer; probe by pointing `judged: 'unreachable'` at the
      declined message and confirming exactly the outage test fails.

## 3. The states

- [x] 3.1 Build the state view model for all six rows of the brief's table —
      locked, explaining, connecting, proving, unlocked, message — with each
      row's body, its buttons and which of them is primary. Verify: a DOM-free
      test per row asserting the body text, the buttons and their enabled state,
      that only the states decision 5 allows offer Try again, and that
      connecting and proving offer no buttons at all.
- [x] 3.2 Build the unlocked row's proof line: `anchorTransaction` from the
      passed outcome, shortened 6 + 4 by `shortenTransaction`, with the address
      built from the whole hash by `explorerTransactionUrl` and opened in a new
      tab with no access to this page. Verify: tests cover a complete line, a
      pass with an unreadable transaction hiding its link rather than linking
      nothing, and one asserting `recordHash` is not shown; probe by building
      the address from the shortened hash and confirming the helper answers
      `null` and the expected tests fail. **Carries design.md decision 2: the
      line reads "Age proven · request recorded on chain", the link is View
      record ↗, this is the request anchor, and a test asserts the words audit
      anchor appear nowhere on the card.**

## 4. The card

- [x] 4.1 Add `web/src/ui/age-lock.ts` and `age-lock.css`: the 18+ pill in the
      card's corner, the area that expands inside the card's cell, the blinking
      dot, and the controls. It takes a snapshot and its ports, imports no
      services, no runtime and no scene, and reuses the window's and the card's
      button styles. Verify: `happy-dom` tests read each state's text and
      buttons off a real card; the no-new-colours guard pulls every literal out
      of `age-lock.css` and fails on one absent from `service-window.css`,
      `agent-card.css` and `delivery-panel.css`, probed with a planted colour
      and the file restored byte-identical.
- [x] 4.2 Hold the figures and the texts in place: the stylesheet declares no
      `--vg-al-*` of its own, every exported property is used, the two lists
      agree in both directions, and the stylesheet spells none of the brief's
      texts in a `content:`. Verify: the four source-test moves
      `service-window.source.test.ts` and `delivery-panel.source.test.ts`
      already use, with comments stripped before any grep; probe each in the
      failing direction.
- [x] 4.3 Add `age-lock.ts` to the explorer host's one-home list in
      `web/src/ui/explorer-link.test.ts` and to the `innerHTML` guard's expected
      set, so the new module is covered by both rather than silently outside
      them. Verify: the host test names the new module and fails if it spells
      `ccdexplorer`; probe by writing the host into `age-lock.ts` and confirming
      exactly that assertion fails, then restore.

## 5. The window: the lock, the area and the ring

- [x] 5.1 Draw the shop card as locked rather than coming soon, and mount the
      age-check area in its cell: the amber 18+ badge, "Prove you're over 18 to
      open it.", Prove I'm 18+, and no COMING SOON pill or muted look. Verify:
      the window's existing card tests gain the locked card's shape, the two
      remaining coming-soon cards still assert muted and "not available", and a
      test asserts activating the shop card opens the area instead of reporting
      the service unavailable.
- [x] 5.2 Add the header's connected badge: the account shortened 4 + 4, shown
      from the moment the wallet connects and for the rest of the page session,
      with the whole account appearing nowhere. Verify: tests cover connected,
      not connected, reopening the window, and a source test that the full
      account string reaches no node; probe by rendering the whole account and
      confirming exactly that test fails.
- [x] 5.3 Put the area's controls in the focus ring, in document order after the
      card they belong to, and keep the Market data report choosable in every
      age-lock state. Verify: Tab and Shift+Tab tests walk the ring with the
      area open and with it closed, a state with no controls adds nothing, Esc
      still closes the window, and a test chooses the Market data report while
      the flow is mid-step and asserts the window closes and reports its id
      once.

## 6. The page

- [x] 6.1 Build the flow at the game page's entry and hand the window its
      ports — ability, connect, begin, prove, judge — as the card's and the
      panel's ports already arrive. Verify: `game-page.source.test.ts` asserts
      the page builds the flow once, passes it to the window, names no age-lock
      state of its own, and never reads an outcome field to decide an unlock.
- [x] 6.2 Hold the two rules the page is where it would break: **no connection
      is requested on load or by anything but the age check**, and **a check
      that finishes while the window is shut is still a pass when it reopens**.
      Verify: a test drives the real lifted flow with stand-in ports through
      load, opening the window, choosing a service, verifying and paying, and
      asserts the wallet was never asked; a second passes mid-check, closes the
      window, reopens it and asserts the unlocked card. Probe the first by
      asking for a connection on load and confirming exactly that test fails.

## 7. Specs, handoff, and the by-hand round

- [x] 7.1 Apply this change's spec delta and probe it: the new `age-lock`
      capability and the four `service-window` requirements, with every existing
      heading byte-identical. Verify: `openspec validate --all --strict` passes
      (a bare `--strict` is a silent no-op), and the service window's existing
      scenarios still pass unchanged where they were not re-worded.
      **`wallet-connection` gained one too**, which the plan did not ask for:
      the connected badge needs an account and `WalletPort` was making exactly
      that call and throwing the answer away. See finding 2.
- [x] 7.2 Write the change up in `docs/handoff/` — `status.md`, `next.md`,
      `obligations.md` and `HANDOFF.md`: what was built, the real capability and
      test counts, what decision 7's answer means for a shop that must outlive a
      server restart, and whichever of decision 5's messages the by-hand round
      could not force, moved to the video run's owed list. Verify: the counts
      are the real ones and `openspec validate --all --strict` passes.
- [x] 7.3 **The by-hand round in a browser — the one task that spends, about
      13.3 CCD over three anchors.** **Not taken: this run was instructed to
      spend nothing, so it is handed over as a checklist rather than performed.**
      Everything above it is built, checked and committed. Follow
      `11-age-lock.md`'s "How to check the rebuild", which was rewritten on
      2026-12-07 to match what was built: steps 1, 2, 4 and 6 are free, step 3
      writes a request anchor **and** an audit anchor (~8.9), and step 5 writes
      one more request anchor (~4.43). `WEB_ORIGIN` must be the origin the
      browser actually uses. Verify: every step of that list, **View record ↗**
      opening the real `CCDVRA` on ccdexplorer.io testnet, and the server's
      labelled audit-anchor line seen beside a real audit anchor — which
      `docs/handoff/obligations.md` has owed since `age-anchor-visibility`.

## Findings worth carrying

1. **The flow the brief called "existing" was unreachable.** It was
   `web/src/dev/age-panel.ts`, and `eslint.config.mjs` gives a non-dev entry
   file every layer but `dev` — so the player-facing lock could not have called
   it where it was. Lifting it was section 1 and the whole change rested on it.
   The move also had to split the sequence from the words: the harness says "the
   request was declined in the wallet" and the card says what the brief says, so
   a stop carries a structured `AgeStopCause` and each view owns its sentences.

2. **The badge needed a value the wallet port was discarding.** `connected()`
   called `getMostRecentlySelectedAccount` and reduced the answer to a boolean.
   `account()` keeps it and `connected()` is now that answer compared against
   null, so the two cannot disagree about one wallet. It prompts nobody, an
   address is public and the player's own, and `wallet-connection` gained the
   requirement rather than the port gaining it quietly.

3. **`ui` may not import `services`, so the vocabulary moved to `shared`.** The
   card must show the flow's real steps and map its real answers, and neither is
   possible if the two layers cannot name the same things.
   `web/src/shared/age-answer.ts` holds the five waits, the thirteen causes, the
   spend ladder and the flattened answer; `answerOf` stays beside the flow,
   because `shared` may not import `@voxel-guard/shared-types` either and
   reading an `AgeOutcome` is what it does.

4. **Two guards failed on their own prose, again.** The colour sweep read
   `age-lock.css`'s doc comment — which names two colour syntaxes as an example
   — and reported one of them as an invented colour. And the page's
   no-state-named-here assertion failed on `'unlocked'`, which is also the
   server's own `GateState`: the page does compare that word, legitimately, and
   the test now says why and asserts the boolean it passes on instead. This is
   `service-window`'s "three in prose" trap for the third and fourth time.

5. **A locked card built a button into a hidden area.** The locked state's one
   control is the card itself, and the renderer was still building its Prove
   button and hiding it — where the window's tab ring could have been handed it.
   Caught by the lock's own test, and the fix is that the locked state builds no
   control at all.
